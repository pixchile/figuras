const test = require('node:test');
const assert = require('node:assert/strict');
const {merge} = require('./catalogo');
const {roundTo90, resolvePacks} = require('./scanner');
const config = require('./config.json');
const kits = ['Uno','Dos'].map((name,i)=>({name,id:String(i).repeat(20),rev:'a'.repeat(20),pieces:500+i}));
const original = [{name:'Uno 9cm',type:'1',id:'old',ref:'A',slug:'uno',category:'Anterior',price:6000,mainImage:'old.jpg'},
    {name:'Otro',type:'1',id:'other',ref:'B',price:5000,mainImage:'other.jpg'}];

test('conserva referencias, recalcula packs y entrega solo dos vistas por kit',()=>{
    const packs = resolvePacks(original,{packs:[{name:'Oferta',items:['A','B'],discount:10}]});
    const [pack,one,other,two] = merge([...packs,...original],kits,config,roundTo90);
    assert.equal(one.id,'old');
    assert.equal(one.slug,'uno');
    assert.equal(two.category,'General');
    assert.equal(one.price,roundTo90(500*config.tipos['1'].precio));
    assert.equal(pack.regularPrice, one.price+other.price);
    assert.equal(pack.packItems[0].mainImage,one.mainImage);
    for(const kit of [one,two]) {
        assert.equal(new Set(kit.images).size,2);
        assert(kit.images.every(path=>path.endsWith('.webp')));
    }
    assert.equal(original[0].mainImage,'old.jpg');
});
test('rechaza rutas externas, marcado y conteos inválidos',()=>{
    for(const change of [{rev:'../datos'}, {name:'<b>'}, {pieces:-1}]) {
        assert.throws(()=>merge(original,[{...kits[0],...change}],config,roundTo90));
    }
});
