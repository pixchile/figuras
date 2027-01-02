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