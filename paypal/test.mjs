import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestPost} from '../functions/api/paypal.js';

const kit='a'.repeat(20), id='123456789ABCDEF12', lines=[{kit,qty:2,price:0}];
const env={PAYPAL_SANDBOX_ID:'test',PAYPAL_SANDBOX_SECRET:'dummy'};
async function request(action,items=lines,origin='https://shop.test') {
    const request=new Request('https://shop.test/api/paypal',{method:'POST',
        headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({action,lines:items,id})});
    return onRequestPost({request,env});
}
test('Sandbox con PayPal y catálogo simulados',async t=>{
    let unit, captures=0, state='APPROVED', payment='COMPLETED';
    t.mock.method(globalThis,'fetch',async (url,options)=>{
        if(url.endsWith('kits.json')) return Response.json([{id:kit,name:'Modelo'}]);
        if(url.endsWith('/token')) return Response.json({access_token:'token'});
        if(url.endsWith('/orders')) {
            unit=JSON.parse(options.body).purchase_units[0];
            return Response.json({id});
        }
        if(url.endsWith('/'+id)) return Response.json({id,status:state,purchase_units:[unit]});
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
    assert.equal((await request('create')).status,200);
    assert.equal(unit.amount.value,'4.00');
    assert.equal(unit.amount.currency_code,'USD');
    assert.equal(unit.items[0].sku,'template-'+kit);
    assert.equal((await request('capture',[{kit,qty:1}])).status,409);
    state='CREATED';
    assert.equal((await request('capture')).status,409);
    assert.equal(captures,0);
    state='APPROVED';
    payment='PENDING';
    assert.equal((await request('capture')).status,409);
    payment='COMPLETED';
    assert.equal((await (await request('capture')).json()).receipt,'receipt');
});