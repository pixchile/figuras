// Compartido por la tienda y el exportador. Solo consume un índice de imágenes.
const catalogoPix = (() => {
    const base = 'https://pixchile.github.io/pix-guias/catalogo/';
    const key = name => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toLowerCase().replace(/\s+\d+cm( largo)?$/, '').replace(/[^a-z0-9]/g, '');
    const aliases = { oshawott:'oshowatt', caterpie:'carterpie', gyarados:'gyarado', cellperfecto:'perfectcell',
        gokurose:'blackgokurose', frierenvox:'frieren', mikuhatsune:'miku', malphitewhastapp:'malphitewhatsapp' };
    function merge(products, kits, config, round) {
        const type = config.tipos['1'];
        if (!type?.precio || !Array.isArray(kits) || !kits.length) throw Error('Faltan kits o precios');
        const result = products.map(p => ({...p}));
        const legacy = new Map(result.filter(p => p.type === '1' && !p.isVariable).map(p => [key(p.name),p]));
        const ids = new Set();
        for (const {name,id,pieces,rev} of kits) {
            if (![id,rev].every(x => typeof x === 'string' && /^[a-f0-9]{20}$/.test(x)) ||
                ids.has(id) || typeof name !== 'string' || !name.trim() || /[<>"'\\]/.test(name) ||
                !Number.isSafeInteger(pieces) || pieces < 1) throw Error('Kit inválido');
            ids.add(id);
            const k = aliases[key(name)] || key(name);
            let p = legacy.get(k);
            if (!p) {
                p = {id:'kit-'+id, ref:'kit/'+id, slug:'kit-'+id, type:'1', typeName:type.nombre,
                    category:'General', name:name[0].toUpperCase()+name.slice(1), isVariable:false, allVariants:[]};
                result.push(p);
            }
            legacy.delete(k);
            const images = [0,1].map(i => base+rev+'-'+i+'.webp');
            const hours = Math.round(pieces/300);
            const fields = {name:p.name, category:p.category, pcs:pieces, hours};
            const fill = tpl => tpl.replace(/{{(name|category|pcs|hours)}}/g, (_,field) => fields[field]);
            Object.assign(p, {images, mainImage:images[0], pieces, buildHours:hours,
                price:round(type.precio*pieces), description:fill(type.descripcion), specs:type.specs.map(fill)});
        }
        const byId = new Map(result.map(p => [p.id,p]));
        return result.filter(pack => {
            if (!pack.isPack) return true;
            const members = pack.memberIds.map(id => byId.get(id));
            if (pack.mainImage === pack.packItems[0].mainImage) {
                pack.mainImage = members[0].mainImage;
                pack.images = [pack.mainImage];
            }
            pack.packItems = pack.packItems.map((item,i) => {
                const {price,images,mainImage} = members[i];
                return {...item,price,images,mainImage};
            });
            pack.pieces = members.reduce((n,m) => n+m.pieces,0);
            pack.buildHours = members.reduce((n,m) => n+m.buildHours,0);
            pack.regularPrice = members.reduce((n,m) => n+m.price,0);
            if (pack.discountType === 'percent') pack.price = round(Math.round(pack.regularPrice*(1-pack.discount/100)));
            pack.savings = pack.regularPrice-pack.price;
            return pack.savings > 0;
        });
    }
    async function load() {
        const response = await fetch(base+'kits.json', {signal:AbortSignal.timeout(6000),cache:'no-cache'});
        if (!response.ok) throw Error('Catálogo HTTP '+response.status);
        return response.json();
    }
    return {merge,load};
})();
if (typeof module !== 'undefined') module.exports = catalogoPix;
