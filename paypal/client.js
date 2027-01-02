(() => {
    const wa = document.querySelector('#cartFooter .checkout-btn');
    const panel = document.createElement('section');
    panel.style.cssText='padding:12px 0;text-align:center;line-height:1.5';
    panel.innerHTML='<strong></strong><div style="margin-top:8px"></div>';
    const [label,slot] = panel.children;
    const status = document.createElement('p');
    status.setAttribute('role','status');
    wa.before(panel);
    document.querySelector('#cartFooter').before(status);
    let pending, settings, loading, uncertain = false;
    const lines = () => cart.map(item=>({
        kit:allProducts.find(p=>p.id===item.id && p.type==='1')?.kitId,qty:item.quantity
    }));
    async function call(action,body={}) {
        const response = await fetch('/api/paypal',{method:'POST',
            headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...body})});
        if (!response.ok) throw Error('PayPal');
        return response.json();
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
            label.textContent='Prueba PayPal · Plantillas digitales · US$'+usd.toFixed(2)+' (sin cobro real)';
        }
    }
    async function setup() {
        settings = await call('config');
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
                pending={snapshot,items,id};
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
                status.textContent='Comprobando pago…';
                try {
                    const {receipt} = await call('capture',{id:orderID,lines:order.items});
                    if (!receipt) throw Error();
                    if (order.snapshot===JSON.stringify(cart)) {
                        cart=[];
                        saveCart();
                        updateCartUI();
                    }
                    pending=null;
                    uncertain=false;
                    slot.hidden=false;
                    status.textContent='Pago de prueba confirmado. Referencia '+receipt;
                } catch {
                    status.textContent='Pago sin confirmar. Revisa PayPal antes de repetir. Pedido '+orderID;
                }
            },
            onCancel() { status.textContent='Pago cancelado. Tu carrito sigue guardado.'; },
            onError() { if (!uncertain) status.textContent='No se pudo iniciar el pago. Revisa el carrito o usa WhatsApp.'; }
        }).render(slot);
    }
    new MutationObserver(update).observe(document.getElementById('cartCount'),{childList:true});
    update();
})();