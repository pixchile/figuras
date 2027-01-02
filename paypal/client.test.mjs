import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

for (const mode of ['sandbox','live']) test('Vista del carrito con SDK simulado · '+mode, async ()=>{
    let buttons,refresh,saved=false;
    const slot={},label={},panel={style:{},children:[label,slot]},status={setAttribute(){}};
    const elements=[];
    let gotStatus=false;
    const ctx={
        Blob,URL,
        cart:[{id:'legacy',isTemplateOnly:true,quantity:1}],
        allProducts:[{id:'legacy',kitId:'a'.repeat(20),type:'1'}],
        document:{
            querySelector:()=>({before(){}}),
            createElement:tag=>tag==='section'?panel:tag==='p'&&!gotStatus?(gotStatus=true,status):{style:{},cloneNode(){return this},replaceChildren(){},append(el){elements.push(el)},showModal(){}},
            getElementById:()=>({before(){}}),
            body:{append(){}},head:{append(script){script.onload();}}
        },
        MutationObserver:class {constructor(fn){refresh=fn} observe(){}},
        window:{paypal:{FUNDING:{PAYPAL:'paypal'},Buttons(opts){buttons=opts;return {render(){}}}}},
        fetch:async()=>Response.json({mode,clientId:'sample',cents:200,id:'ORDER',receipt:'CONFIRMED',delivery:{mode:mode==='live'?'guides':'preview',links:[{name:'Modelo',url:'https://example.com/demo.webp'}]}}),
        saveCart(){saved=true},updateCartUI(){refresh()}
    };
    runInNewContext(readFileSync('paypal/client.js','utf8'),ctx);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(label.textContent.includes('sin cobro real'),mode==='sandbox');
    assert.match(label.textContent,/2\.00/);
    await buttons.createOrder();
    ctx.cart[0].quantity=2;
    refresh();
    assert.match(label.textContent,/4\.00/);
    await buttons.onApprove({orderID:'ORDER'});
    assert.equal(saved,false);
    buttons.onCancel();
    assert.equal(ctx.cart.length,1);
    await buttons.createOrder();
    await buttons.onApprove({orderID:'ORDER'});
    assert.equal(ctx.cart.length,0);
    assert.equal(saved,true);
    assert.match(status.textContent,/CONFIRMED/);
    assert.equal(status.textContent.includes('Pago de prueba'),mode==='sandbox');
    assert.ok(elements.some(x=>x.download==='PixChile-CONFIRMED.txt'));
    assert.ok(elements.some(x=>x.href==='https://example.com/demo.webp'));
    ctx.cart.push({type:'1'});
    refresh();
    assert.equal(panel.hidden,true);
});