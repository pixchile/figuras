import {deliver} from '../../paypal/delivery.js';
// Only the production hostname can serve Live. Default to Sandbox.
const cents = 200;
const shop='https://figuras-6it.pages.dev';
const catalog = 'https://pixchile.github.io/pix-guias/catalogo/kits.json';
const money = cents => ({currency_code:'USD', value:(cents/100).toFixed(2)});
const reply = (body,status=200) => Response.json(body,{status,headers:{'Cache-Control':'no-store'}});

async function json(url,options={}) {
    const res = await fetch(url,{...options,signal:AbortSignal.timeout(12000)});
    if (!res.ok) throw Error('Upstream');
    return res.json();
}

export async function onRequestPost({request,env}) {
    if (request.headers.get('Origin') !== new URL(request.url).origin ||
        request.headers.get('Content-Type') !== 'application/json') return reply({},403);
    const mode=env.PAYPAL_MODE ?? 'sandbox';
    const live=mode==='live';
    if (!['live','sandbox'].includes(mode) || (live && new URL(request.url).origin!==shop)) return reply({},503);
    const api=live?'https://api-m.paypal.com':'https://api-m.sandbox.paypal.com';
    const clientId=live?env.PAYPAL_LIVE_ID:env.PAYPAL_SANDBOX_ID;
    const secret=live?env.PAYPAL_LIVE_SECRET:env.PAYPAL_SANDBOX_SECRET;
    if (!clientId || !secret || (live && !env.PIX_INDEX_READ)) return reply({},503);
    const prefix=live?'__Host-pix-live-':'__Host-pix-';
    const data = await request.json().catch(()=>null);
    if (data?.action === 'config') return reply({clientId,cents,mode});
    // Do not accept payments from stale tabs showing the other environment.
    if ((data?.mode ?? 'sandbox')!==mode) return reply({},409);
    const action=data?.action;
    const cookie=(request.headers.get('Cookie')||'').split(/; */);
    const saved=cookie.filter(c=>c.startsWith(prefix)).map(c=>/^([A-Z0-9]{10,32})=/.exec(c.slice(prefix.length))?.[1]).filter(Boolean);
    const recover=action==='recover';
    const id=data?.id ?? (recover?saved.at(-1):undefined);
    let lines=data?.lines;
    if (!['create','capture','recover'].includes(action)) return reply({},400);
    if (action!=='create' && !saved.includes(id)) return reply({},403);
    const valid=()=>Array.isArray(lines) && lines.length>0 && lines.length<=50 &&
        new Set(lines.map(x=>x?.kit)).size===lines.length &&
        lines.every(x=>typeof x?.kit==='string' && /^[a-f0-9]{20}$/.test(x.kit) &&
            Number.isInteger(x.qty) && x.qty>=1 && x.qty<=99);
    if (!recover && !valid()) return reply({},400);
    try {
        const token = await json(api+'/v1/oauth2/token',{
            method:'POST', headers:{Authorization:'Basic '+btoa(clientId+':'+secret),
                'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials'
        });
        const orders = (suffix,body,key)=>json(api+'/v2/checkout/orders'+suffix,{
            method:body?'POST':'GET',headers:{Authorization:'Bearer '+token.access_token,
                'Content-Type':'application/json',Prefer:'return=representation',
                ...(key?{'PayPal-Request-Id':key}:{})},body:body?JSON.stringify(body):undefined
        });
        const existing=action==='create'?null:await orders('/'+id);
        if (action!=='create') {
            const unit=existing.purchase_units?.[0];
            if (!unit?.custom_id || !cookie.includes(prefix+id+'='+unit.custom_id)) return reply({},403);
            if (recover) {
                if (existing.status!=='COMPLETED') return reply({},409);
                // Only use PayPal's line items. Recovery must never initiate a capture.
                lines=unit.items?.map(i=>({kit:/^template-([a-f0-9]{20})$/.exec(i.sku)?.[1],qty:Number(i.quantity)}));
                if (!valid()) return reply({},409);
            }
        }
        const kits = await json(catalog);
        const byId = new Map(kits.map(k=>[k.id,k]));
        if (lines.some(x=>!byId.has(x.kit))) return reply({},409);
        const items = lines.map(({kit,qty})=>{
            const k = byId.get(kit);
            return {sku:'template-'+kit, name:('Plantilla digital '+(k.tipo==='2D'?'2D ':'')+k.name).slice(0,120),
                quantity:String(qty),category:'DIGITAL_GOODS',unit_amount:money(cents)};
        });
        const total = money(lines.reduce((n,x)=>n+x.qty*cents,0));
        if (action==='create') {
            const session=crypto.randomUUID();
            const order = await orders('',{intent:'CAPTURE',
                payment_source:{paypal:{experience_context:{shipping_preference:'NO_SHIPPING',user_action:'PAY_NOW'}}},
                purchase_units:[{reference_id:'pix-templates',custom_id:session,items,amount:{...total,breakdown:{item_total:total}}}]
            },crypto.randomUUID());
            if (!/^[A-Z0-9]{10,32}$/.test(order.id || '')) return reply({},502);
            // Bind the approved order to this browser before granting access.
            return Response.json({id:order.id},{headers:{'Cache-Control':'no-store',
                'Set-Cookie':prefix+order.id+'='+session+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400'}});
        }
        const order = existing;
        const unit = order.purchase_units?.[0];
        const matches = a=>a?.currency_code==='USD' && a.value===total.value;
        if (order.id!==id || order.purchase_units?.length!==1 || unit?.reference_id!=='pix-templates' ||
            !matches(unit.amount) || unit.items?.length!==items.length ||
            !items.every(i=>unit.items.some(j=>j.sku===i.sku && j.quantity===i.quantity &&
                j.unit_amount?.currency_code==='USD' && j.unit_amount.value===i.unit_amount.value))) return reply({},409);
        // Resolve every guide privately before charging. Never send links for a pending capture.
        let delivery;
        if (live && !recover && order.status==='APPROVED') {
            try { delivery=await deliver(env,order,lines,byId); } catch {}
            if (delivery?.mode!=='guides' || delivery.links.length!==items.length)
                return reply({reason:'delivery_unavailable'},503);
        }
        const result = !recover && order.status==='APPROVED' ? await orders('/'+id+'/capture',{},'pix-'+id) : order;
        const capture = result.purchase_units?.[0]?.payments?.captures?.[0];
        if (result.status!=='COMPLETED' || capture?.status!=='COMPLETED' ||
            !capture.id || !matches(capture.amount)) return reply({},409);
        try {
            delivery ??= await deliver(env,order,lines,byId);
        } catch {
            // Preserve the receipt even if the private index is temporarily unavailable.
            delivery={mode:'unavailable',links:[]};
        }
        return reply({receipt:capture.id,delivery,id,mode});
    } catch {
        return reply({},502);
    }
}