const test = require('node:test');
const assert = require('node:assert/strict');
const {merge} = require('./catalogo');
const {roundTo90, resolvePacks} = require('./scanner');
const config = require('./config.json');
const kits = ['Uno','Dos'].map((name,i)=>({name,id:String(i).repeat(20),rev:'a'.repeat(20),pieces:500+i,dims:[10,14,17]}));
const original = [{kitId:kits[0].id,name:'Uno 9cm',type:'1',id:'old',ref:'A',slug:'uno',category:'Anterior',price:6000,mainImage:'old.jpg'},
    {name:'Otro',type:'2',id:'other',ref:'B',price:5000,mainImage:'other.jpg'}];

test('conserva referencias, recalcula packs y entrega solo dos vistas por kit',()=>{
    const packs = resolvePacks(original,{packs:[{name:'Oferta',items:['A','B'],discount:10}]});
    const [pack,other,one,two] = merge([...packs,...original],kits,config,roundTo90);
    assert.equal(one.id,'old');
    assert.equal(one.slug,'uno');
    assert.equal(one.name,'Uno');
    assert(one.specs.includes('Medidas: 7 × 9.8 × 8.5 cm (ancho × fondo × alto)'));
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
    for(const change of [{rev:'../datos'}, {name:'<b>'}, {pieces:-1}, {dims:[10,14]}, {dims:[0,1,1]}]) {
        assert.throws(()=>merge(original,[{...kits[0],...change}],config,roundTo90));
    }
});
test('filtra kits retirados y sus packs, aunque existan fotos antiguas',()=>{
    const packs = resolvePacks(original,{packs:[{name:'Oferta',items:['A','B'],discount:10}]});
    const products = merge([...packs,...original],kits.slice(1),config,roundTo90);
    assert.deepEqual(products.map(p=>p.name),['Otro','Dos']);
});
test('aplica etiquetas por nombre, prefijo o excepción',()=>{
    const {tagsFor}=require('./catalogo');
    const rules=require('./etiquetas.json');
    assert.deepEqual(tagsFor('PIKACHU',rules),['Pokémon','Videojuegos','Anime']);
    assert(tagsFor('Bonsái nuevo',rules).includes('Plantas'));
    assert.equal(tagsFor('Sans Undertale',rules)[0],'Undertale');
    assert.deepEqual(tagsFor('Sin clasificar',rules),['General']);
});
