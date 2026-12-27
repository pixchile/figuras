// Compartido por la tienda y el exportador. Solo consume un índice de imágenes.
const catalogoPix = (() => {
    const base = 'https://pixchile.github.io/pix-guias/catalogo/';
    const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    function tagsFor(name, rules = {}) {
        const value = normalize(name);
        const manual = Object.entries(rules.manuales || {}).find(([n]) => normalize(n) === value);
        const match = rules.reglas?.find(r =>
            r.nombres?.some(n => normalize(n) === value) ||
            r.prefijos?.some(prefix => value.startsWith(normalize(prefix))));
        const tags = [...new Set(manual?.[1] ?? match?.etiquetas ?? [])];
        if (tags.some(t => typeof t !== 'string' || !t.trim() || /[<>"&]/.test(t))) throw Error('Etiqueta inválida');
        return tags.length ? tags : ['General'];
    }
    function merge(products, kits, config, round, rules) {
        const type = config.tipos['1'];
        if (!type?.precio || !Array.isArray(kits) || !kits.length) throw Error('Faltan kits o precios');
        const result = products.filter(p => p.type !== '1').map(p => ({...p}));
        const legacy = new Map(products.filter(p => p.kitId).map(p => [p.kitId,p]));
        const ids = new Set();
        for (const {name,id,pieces,rev,dims,tipo} of kits) {
            const dimsOk = dims === undefined ||
                (Array.isArray(dims) && dims.length === 3 && dims.every(n => Number.isSafeInteger(n) && n > 0));
            if (![id,rev].every(x => typeof x === 'string' && /^[a-f0-9]{20}$/.test(x)) ||
                ids.has(id) || typeof name !== 'string' || !name.trim() || /[<>"'\\]/.test(name) ||
                !Number.isSafeInteger(pieces) || pieces < 1 || !dimsOk) throw Error('Kit inválido');
            ids.add(id);
            const flat = tipo === '2D';
            const labels = tagsFor(name, rules);
            const tags = flat ? [...new Set(['Figuras 2D', ...labels.filter(t => t !== 'General')])] : labels;
            const p = {id:'kit-'+id, ref:'kit/'+id, slug:'kit-'+id, ...legacy.get(id),
                name:name[0].toUpperCase()+name.slice(1) + (flat && !/\b2d\b/i.test(name) ? ' 2D' : ''),
                kitId:id, type:'1', typeName:type.nombre, tags, category:tags[0],
                isVariable:false, allVariants:[]};
            result.push(p);
            const images = [0,1].map(i => base+rev+'-'+i+'.webp');
            const hours = Math.round(pieces/300);
            const measures = dims
                ? [dims[0]*7, dims[1]*7, dims[2]*5].map(mm => Number((mm/10).toFixed(1))).join(' × ') + (flat ? ' cm (ancho × alto × grosor)' : ' cm (ancho × fondo × alto)')
                : '';
            const fields = {name:p.name, category:p.category, pcs:pieces, hours, dims:measures};
            const fill = tpl => {
                if (tpl.includes('{{dims}}') && !measures) return null;
                return tpl.replace(/{{(name|category|pcs|hours|dims)}}/g, (_,field) => fields[field]);
            };
            Object.assign(p, {images, mainImage:images[0], pieces, buildHours:hours,
                price:round(type.precio*pieces), description:fill(type.descripcion) ?? '',
                specs:type.specs.map(fill).filter(Boolean)});
        }
        const byId = new Map(result.map(p => [p.id,p]));
        return result.filter(pack => {
            if (!pack.isPack) return true;
            const members = pack.memberIds.map(id => byId.get(id));
            if (members.some(m => !m)) return false;
            if (pack.mainImage === pack.packItems[0].mainImage) {
                pack.mainImage = members[0].mainImage;
                pack.images = [pack.mainImage];
            }
            pack.packItems = pack.packItems.map((item,i) => {
                const {price,images,mainImage,category} = members[i];
                return {...item,price,images,mainImage,category};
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
    return {merge,load,tagsFor,normalize};
})();
if (typeof module !== 'undefined') module.exports = catalogoPix;
