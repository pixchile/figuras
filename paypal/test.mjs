import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestPost} from '../functions/api/paypal.js';

import {createHash} from 'node:crypto';
let cookie='';
const kit=createHash('sha256').update('Demo.vox').digest('hex').slice(0,20), id='123456789ABCDEF12', lines=[{kit,qty:2,price:0}];
const env={PAYPAL_SANDBOX_ID:'test',PAYPAL_SANDBOX_SECRET:'dummy'};
async function request(action,items=lines,origin='https://shop.test') {
    const request=new Request('https://shop.test/api/paypal',{method:'POST',
        headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({action,lines:items,id})});
    return onRequestPost({request,env});
}
test('Sandbox con PayPal y catálogo simulados',async t=>{
    let unit, captures=0, state='APPROVED', payment='COMPLETED';
    t.mock.method(globalThis,'fetch',async (url,options)=>{
        if(url.endsWith('kits.json')) return Response.json([{id:kit,name:'Modelo',rev:'1'.repeat(20)}]);
        if(url.startsWith('https://api.github.com/')) return Response.json({modelos:[
            {archivo:'Demo.vox',slug:'d'.repeat(24)},{archivo:'Otro.vox',slug:'e'.repeat(24)}]});
        if(url.endsWith('/token')) return Response.json({access_token:'token'});
        if(url.endsWith('/orders')) {
            unit=JSON.parse(options.body).purchase_units[0];
            return Response.json({id});
        }
        if(url.endsWith('/'+id)) return Response.json({id,payer:{email_address:'test@personal.example.com'},status:state,purchase_units:[unit]});
        if(url.endsWith('/capture')) {
            captures++;
            assert.equal(options.headers['PayPal-Request-Id'],'pix-'+id);
            return Response.json({status:'COMPLETED',purchase_units:[{payments:{captures:[
                {status:payment,amount:unit.amount,id:'receipt'}]}}]});
        }
        throw Error('URL inesperada');
    });
    assert.equal((await request('create',lines,'https://other.test')).status,403);
    for(const bad of [[],[...lines,...lines],[{kit,qty:-1}],[{kit,qty:1.5}],[{kit,qty:100}],[{id:'physical',qty:1}]])
        assert.equal((await request('create',bad)).status,400);
    assert.equal((await request('create',[{kit:'b'.repeat(20),qty:1}])).status,409);
    assert.equal((await (await request('config')).json()).cents,200);
    const created=await request('create');
    assert.equal(created.status,200);
    assert.equal((await request('capture')).status,403);
    cookie=created.headers.get('set-cookie').split(';')[0];
    assert.equal(unit.amount.value,'4.00');
    assert.equal(unit.amount.currency_code,'USD');
    assert.equal(unit.items[0].sku,'template-'+kit);
    assert.equal((await request('capture',[{kit,qty:1}])).status,409);
    state='CREATED';
    assert.equal((await request('capture')).status,409);
    assert.equal(captures,0);
    state='APPROVED';
    assert.equal((await request('recover')).status,409);
    assert.equal(captures,0);
    payment='PENDING';
    assert.equal((await request('capture')).status,409);
    payment='COMPLETED';
    const result=await (await request('capture')).json();
    assert.equal(result.receipt,'receipt');
    assert.equal(result.delivery.mode,'preview');
    assert.ok(result.delivery.links[0].url.endsWith('.webp'));
    state='COMPLETED';
    unit.payments={captures:[{id:'receipt',status:'COMPLETED',amount:unit.amount}]};
    env.PIX_TEST_BUYER='test@personal.example.com';
    const retry=async()=> (await (await request('recover',[])).json()).delivery;
    assert.equal((await retry()).mode,'unavailable');
    env.PIX_INDEX_READ='mock';
    const delivered=await retry();
    assert.equal(delivered.mode,'guides');
    assert.deepEqual(delivered.links,[{name:'Modelo',url:'https://pixchile.github.io/pix-guias/?g='+'d'.repeat(24)}]);
    env.PIX_TEST_BUYER='other@personal.example.com';
    assert.equal((await retry()).mode,'preview');
    cookie=cookie.split('=')[0]+'=wrong';
    assert.equal((await request('recover')).status,403);
    assert.equal(captures,2);
});

test('Live aislado, índice privado obligatorio y entrega tras captura completa', async t=>{
    const shop='https://figuras-6it.pages.dev';
    const live={PAYPAL_MODE:'live',PAYPAL_LIVE_ID:'live-id',PAYPAL_LIVE_SECRET:'mock',PIX_INDEX_READ:'example'};
    let session='',unit,available=false,calls=0,paid=false;
    const send=(action,mode='live',origin=shop)=>onRequestPost({env:live,request:new Request(origin+'/api/paypal',{
        method:'POST',headers:{Origin:origin,Cookie:session,'Content-Type':'application/json'},
        body:JSON.stringify({action,id,mode,lines})})});
    t.mock.method(globalThis,'fetch',async (url,opts)=>{
        if(url.endsWith('kits.json')) return Response.json([{id:kit,name:'Demo'}]);
        if(url.startsWith('https://api.github.com/')) return available?
            Response.json({modelos:[{archivo:'Demo.vox',slug:'a'.repeat(24)}]}):Response.json({}, {status:403});
        assert.equal(new URL(url).origin,'https://api-m.paypal.com');
        if(url.endsWith('/token')) {
            assert.equal(opts.headers.Authorization,'Basic '+btoa('live-id:mock'));
            return Response.json({access_token:'mock'});
        }
        if(url.endsWith('/orders')) {
            unit=JSON.parse(opts.body).purchase_units[0];
            return Response.json({id});
        }
        if(url.endsWith('/'+id)) return Response.json({id,status:'APPROVED',purchase_units:[unit]});
        if(url.endsWith('/capture')) {
            calls++;
            return Response.json({status:'COMPLETED',purchase_units:[{payments:{captures:[
                {status:paid?'COMPLETED':'PENDING',amount:unit.amount,id:'receipt'}]}}]});
        }
        throw Error('Unexpected request');
    });
    assert.equal((await send('config','live','https://preview.test')).status,503);
    assert.deepEqual(await (await send('config')).json(),{mode:'live',cents:200,clientId:'live-id'});
    assert.equal((await send('create','sandbox')).status,409);
    const created=await send('create');
    session=created.headers.get('set-cookie').split(';')[0];
    assert.ok(session.startsWith('__Host-pix-live-'));
    assert.equal((await send('capture')).status,503);
    assert.equal(calls,0);
    available=true;
    const pending=await send('capture');
    assert.equal(pending.status,409);
    assert.equal((await pending.json()).delivery,undefined);
    paid=true;
    const confirmed=await (await send('capture')).json();
    assert.equal(confirmed.delivery.mode,'guides');
    assert.equal(confirmed.mode,'live');
    assert.equal(confirmed.delivery.links.length,1);
});