// Backend only. Sandbox purchases never unlock guides for arbitrary test accounts.
const indexUrl='https://api.github.com/repos/pixchile/pix-guias-fuente/contents/indice.json?ref=main';
const guideBase='https://pixchile.github.io/pix-guias/?g=';
const catalogBase='https://pixchile.github.io/pix-guias/catalogo/';

async function catalogId(filename) {
    // Same filename convention as herramientas/catalogo.mjs.
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(filename));
    return Array.from(new Uint8Array(bytes,0,10),n=>n.toString(16).padStart(2,'0')).join('');
}

export async function deliver(env,order,lines,byId) {
    const allowed=env.PIX_TEST_BUYER?.trim().toLowerCase();
    const email=order.payment_source?.paypal?.email_address || order.payer?.email_address;
    const selected=lines.map(({kit})=>byId.get(kit));
    const title=k=>k.name+(k.tipo==='2D'?' (2D)':'');
    if (env.PAYPAL_MODE!=='live' && (!allowed || !allowed.endsWith('@personal.example.com') || email?.toLowerCase()!==allowed)) {
        return {mode:'preview',links:selected.map(k=>{
            if (!/^[a-f0-9]{20}$/.test(k.rev)) throw Error('Preview unavailable');
            return {name:title(k),url:catalogBase+k.rev+'-0.webp'};
        })};
    }
    if (!env.PIX_INDEX_READ) return {mode:'unavailable',reason:'missing',links:[]};
    const response=await fetch(indexUrl,{
        headers:{Authorization:'Bearer '+env.PIX_INDEX_READ,Accept:'application/vnd.github.raw+json',
            'User-Agent':'PixChile-Delivery','Cache-Control':'no-cache'},
        redirect:'error',signal:AbortSignal.timeout(10000)
    });
    if (!response.ok) return {mode:'unavailable',reason:'denied',links:[]};
    const {modelos}=await response.json();
    const lookup=new Map();
    const wanted=new Set(lines.map(l=>l.kit));
    await Promise.all(modelos.map(async row=>{
        if (typeof row.archivo!=='string') return;
        const kit=await catalogId(row.archivo);
        if (!wanted.has(kit)) return;
        if (lookup.has(kit) || !/^[a-f0-9]{24}$/.test(row.slug)) throw Error('Invalid index');
        lookup.set(kit,row.slug);
    }));
    if (selected.some(k=>!lookup.has(k.id))) return {mode:'unavailable',reason:'unmatched',links:[]};
    return {mode:'guides',links:selected.map(k=>{
        return {name:title(k),url:guideBase+lookup.get(k.id)};
    })};
}