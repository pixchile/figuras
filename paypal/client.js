(() => {
    const wa = document.querySelector('#cartFooter .checkout-btn');
    const panel = document.createElement('section');
    panel.style.cssText='padding:12px 0;text-align:center;line-height:1.5';
    panel.innerHTML='<strong></strong><div style="margin-top:8px"></div>';
    const [label,slot] = panel.children;
    const status = document.createElement('p');
    status.setAttribute('role','status');
    const inline=document.createElement('div');
    inline.style.cssText='display:grid;gap:8px;overflow-wrap:anywhere';
    wa.before(panel);
    document.querySelector('#cartFooter').before(status,inline);
    let pending, settings, loading, uncertain = false;
    const lines = () => cart.map(item=>({
        kit:allProducts.find(p=>p.id===item.id && p.type==='1')?.kitId,qty:item.quantity
    }));
    let configPromise;
    async function getConfig() {
        return configPromise ??= call('config');
    }
    async function call(action,body={}) {
        if (action!=='config') body.mode=(await getConfig()).mode;
        const response = await fetch('/api/paypal',{method:'POST',
            headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...body})});
        if (!response.ok) {
            const {reason}=await response.json().catch(()=>({}));
            throw Object.assign(Error('PayPal'),{status:response.status,reason});
        }
        return response.json();
    }
    const recover=document.createElement('button');
    recover.type='button';
    recover.className='checkout-btn';
    document.querySelector('#cartFooter').before(recover);
    const key=mode=>'pix-last-'+mode+'-order';
    function remember(order) {
        recover.textContent='Recuperar mis guías';
        recover.onclick=()=>confirmPayment(order,true);
        if (order.id) {
            try { sessionStorage.setItem(key(order.mode),JSON.stringify({id:order.id})); } catch {}
        }
    }
    remember({});
    recover.onclick=async()=>{
        let saved;
        try { saved=JSON.parse(sessionStorage.getItem(key((await getConfig()).mode))); } catch {}
        await confirmPayment(saved?.id?saved:{},true);
    };

    function showDelivery(receipt,delivery) {
        inline.replaceChildren();
        if (!delivery?.links?.length) {
            status.textContent+=' Entrega pendiente. '+({
                missing:'Falta configurar el acceso al índice de guías.',
                denied:'GitHub no permitió leer el índice privado.',
                unmatched:'La guía no figura en el índice.'
            }[delivery?.reason] || 'No se pudo cargar el índice de guías.')+' Puedes recuperar el pedido sin pagar otra vez.';
            return;
        }
        const preview=delivery.mode==='preview';
        status.textContent+=preview?' · Vista previa. La cuenta de prueba no está autorizada para abrir guías.':' · Tus plantillas digitales';
        const dialog=document.createElement('dialog');
        dialog.style.cssText='margin:auto;padding:24px;border:0;border-radius:18px;width:min(90vw,440px);max-height:80vh;color:#172535;background:white;box-shadow:0 16px 64px #12233740';
        const add=(tag,text)=>{
            const el=document.createElement(tag);
            el.textContent=text;
            el.style.cssText='display:block;margin:12px 0;overflow-wrap:anywhere';
            dialog.append(el);
            return el;
        };
        add('h2',preview?'Vistas previas de prueba':'Tus plantillas digitales');
        add('p',preview?'Sandbox · Solo imágenes de muestra. No se hizo ningún cobro.':'Guarda tus enlaces privados antes de cerrar esta pestaña.');
        const rows=['PixChile · '+receipt];
        for (const {name,url} of delivery.links) {
            const link=add('a',(preview?'Ver imagen · ':'Abrir guía · ')+name);
            link.href=url;
            link.target='_blank';
            link.rel='noopener noreferrer';
            inline.append(link.cloneNode(true));
            rows.push(name,url,'');
        }
        const save=add('a','Guardar enlaces (.txt)');
        save.href=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/plain;charset=utf-8'}));
        save.download='PixChile-'+receipt+'.txt';
        const copy=save.cloneNode(true);
        copy.onclick=()=>{copy.href=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/plain;charset=utf-8'}));const href=copy.href;setTimeout(()=>URL.revokeObjectURL(href),60000);};
        inline.append(copy);
        add('small','Referencia '+receipt);
        const close=add('button','Cerrar');
        close.className='checkout-btn';
        close.onclick=()=>dialog.close();
        dialog.onclose=()=>{URL.revokeObjectURL(save.href);dialog.remove();};
        document.body.append(dialog);
        dialog.showModal();
    }

    async function confirmPayment(order,lookup=false) {
        recover.disabled=true;
        status.textContent='Comprobando pago…';
        try {
            const {receipt,delivery,id,mode}=await call(lookup?'recover':'capture',{id:order.id,lines:order.items});
            if (!receipt) throw Error();
            if (!lookup && order.snapshot===JSON.stringify(cart)) {
                cart=[];
                saveCart();
                updateCartUI();
            }
            pending=null;
            uncertain=false;
            slot.hidden=false;
            remember({id:id||order.id,mode});
            status.textContent=(mode==='live'?'Pago confirmado. Referencia ':'Pago de prueba confirmado. Referencia ')+receipt;
            try { showDelivery(receipt,delivery); }
            catch {status.textContent+=' Vuelve a consultar el pedido para abrir los enlaces.';}
        } catch (error) {
            if (error.reason==='delivery_unavailable') {
                uncertain=false;
                slot.hidden=false;
                status.textContent='No pudimos preparar las guías. No se realizó el cobro. Inténtalo más tarde.';
                return;
            }
            status.textContent=lookup ? (error.status===403?'No se encontró la sesión de compra en este navegador.':'No se pudo recuperar el pedido. No se realizó otro cobro.') : 'No se pudo verificar el pedido '+order.id+'. Revisa PayPal antes de repetir.';
        } finally {
            recover.disabled=false;
        }
    }
    function update() {
        const digital = cart.length && cart.every(i=>i.isTemplateOnly);
        panel.hidden = !digital;
        if (!digital) return;
        if (!loading) loading = setup().catch(()=>{
            label.textContent='PayPal no disponible. Puedes pedir por WhatsApp.';
        });
        if (settings) {
            const usd = cart.reduce((n,x)=>n+x.quantity*settings.cents,0)/100;
            label.textContent=settings.mode==='live'
                ? 'Pagar con PayPal · US$'+usd.toFixed(2)+' en total · Entrega en pantalla. Guarda tus enlaces al pagar.'
                : 'Prueba PayPal · Plantillas digitales · US$'+usd.toFixed(2)+' (sin cobro real)';
        }
    }
    async function setup() {
        settings = await getConfig();
        update();
        await new Promise((resolve,reject)=>{
            const script = document.createElement('script');
            script.onload=resolve;
            script.onerror=reject;
            script.src='https://www.paypal.com/sdk/js?currency=USD&intent=capture&client-id='+encodeURIComponent(settings.clientId);
            document.head.append(script);
        });
        await window.paypal.Buttons({
            fundingSource:window.paypal.FUNDING.PAYPAL,
            style:{layout:'vertical',height:42},
            async createOrder() {
                status.textContent='';
                if (!cart.length || !cart.every(i=>i.isTemplateOnly) || uncertain) throw Error();
                const snapshot = JSON.stringify(cart);
                const items = lines();
                const {id} = await call('create',{lines:items});
                if (!id) throw Error();
                pending={snapshot,items,id,mode:settings.mode};
                return id;
            },
            async onApprove({orderID}) {
                if (!pending || pending.id!==orderID || pending.snapshot!==JSON.stringify(cart)) {
                    status.textContent='El carrito cambió. Revisa el pedido y vuelve a intentarlo.';
                    return;
                }
                const order = pending;
                uncertain = true;
                slot.hidden = true;
                remember(order);
                await confirmPayment(order);
            },
            onCancel() { status.textContent='Pago cancelado. Tu carrito sigue guardado.'; },
            onError() { if (!uncertain) status.textContent='No se pudo iniciar el pago. Revisa el carrito o usa WhatsApp.'; }
        }).render(slot);
    }
    new MutationObserver(update).observe(document.getElementById('cartCount'),{childList:true});
    update();
})();