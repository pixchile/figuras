// Fichas y colecciones estáticas de Pixchile. No dependen de JavaScript en el navegador.
const fs = require('node:fs');
const path = require('node:path');
const esc = v => String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const money = v => '$' + v.toLocaleString('es-CL');
const slug = v => v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const tags = p => p.tags || [p.category];
const kind = p => p.isPack ? 'Pack de figuras' : p.type === '1' ? 'Kit de armado' : p.typeName;
const time = h => !h ? 'menos de una hora' : h === 1 ? 'una hora' : h + ' horas';
const alt = (p,i) => (p.altText || (p.name + ' · ' + kind(p))) + (i ? ' · vista ' + (i+1) : '');
const descriptions = {
    'Figuras 2D': 'Arma figuras planas con una sola capa de mini bloques. Compara los diseños, las medidas y el número de piezas de cada kit.',
    'Pokémon': 'Encuentra Pokémon por separado o reúne varios personajes en un pack. Compara el tamaño de las figuras y las piezas de cada kit.',
    'Dragon Ball': 'Elige tu personaje de Dragon Ball y compara las versiones disponibles por tamaño, precio y tiempo de armado.',
    'Videojuegos': 'Explora personajes y objetos de videojuegos para armar con mini bloques. Cada ficha muestra el precio y las piezas del kit.',
    'Ajolotes': 'Compara los colores y diseños de los ajolotes. Abre cada modelo para ver sus detalles desde distintos ángulos.',
    'Plantas': 'Desde mini cactus hasta bonsáis, elige una planta de bloques según el espacio de tu escritorio o repisa.',
    'Bonsáis': 'Compara las copas y los colores de los bonsáis de mini bloques. Revisa las medidas de cada árbol antes de elegir.',
    'Cactus': 'Explora los mini cactus y combina varios diseños para armar tu propio jardín de bloques.',
    'Anime': 'Encuentra figuras de tus series de anime favoritas y revisa cuánto tiempo lleva armar cada personaje.',
    'Gatos': 'Elige un gato de mini bloques por su diseño y compara cuántas piezas lleva cada figura.',
    'Calaveras': 'Descubre los motivos y combinaciones de colores de las calaveras para armar pieza a pieza.',
    'Vehículos': 'Compara vehículos de mini bloques por sus dimensiones y el número de piezas de cada modelo.',
    'Packs': 'Revisa qué figuras vienen juntas y cuánto cuesta el conjunto antes de elegir tu pack.',
    'Animales': 'Descubre ajolotes, aves, gatos y otros animales para armar. Compara los modelos según las piezas y el tiempo de armado.',
    'League of Legends': 'Encuentra campeones de League of Legends en mini bloques y consulta el tamaño final de cada figura.'
};

function generate(out, products, config) {
    const base = config.siteUrl.replace(/\/+$/, '') + '/';
    const productPath = p => 'productos/' + p.slug + '/';
    const categoryPath = t => 'categorias/' + slug(t) + '/';
    const images = p => [...new Set([p.mainImage,...(p.images || [])].filter(Boolean).map(src => new URL(src,base).href))];
    const entries = [];
    function register(route, pics = []) {
        entries.push('<url><loc>' + esc(base+route) + '</loc>' +
            pics.map(src => '<image:image><image:loc>'+esc(src)+'</image:loc></image:image>').join('') + '</url>');
    }
    register('');
    const categories = Object.keys(descriptions).filter(t => products.some(p => tags(p).includes(t)));
    const links = labels => labels.map(t => `<a href="../../${categoryPath(t)}">${esc(t)}</a>`).join(' ');
    function page(route, title, desc, content, pics, schema) {
        const url = esc(base+route);
        const dir = path.join(out,route);
        fs.mkdirSync(dir,{recursive:true});
        register(route, schema ? pics : []);
        const html = `<!doctype html>
<html lang="es-CL">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | Pixchile</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta property="og:title" content="${esc(title)} | Pixchile">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="${schema?'product':'website'}">
<meta property="og:url" content="${url}">
${pics.length ? '<meta property="og:image" content="'+esc(pics[0])+'">' : ''}
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="../../seo.css">
${schema ? '<script type="application/ld+json">'+JSON.stringify(schema).replaceAll('<','\\u003c')+'</script>' : ''}
</head>
<body>
<header><a class="brand" href="../../">Pixchile</a><a href="../../#catalogo">Ver catálogo</a></header>
<main>${content}</main>
<footer><a href="../../categorias/todas/">Todas las figuras</a><span>Envíos a todo Chile · Despacho a cargo del comprador</span></footer>
</body></html>\n`;
        fs.writeFileSync(path.join(dir,'index.html'),html);
    }
    const itemLink = p => `<a href="../../${productPath(p)}">${esc(p.name)}</a>`;
    const memberById = new Map(products.map(p=>[p.id,p]));
    for (const p of products) {
        const pics = images(p);
        const kit = p.type === '1';
        const count = p.pieces?.toLocaleString('es-CL');
        const title = kit ? `${p.name} · Kit de ${count} piezas${p.category === 'General' ? '' : ' · '+p.category}` : p.name + ' · ' + kind(p);
        const specs = (p.specs || []).filter(s => !/^(Piezas:|Tiempo de Armado:)/i.test(s))
            .map(s => s.replace(/(\d)\.(\d)/g,'$1,$2'));
        const measures = specs.find(s => s.startsWith('Medidas:'));
        const height = measures?.match(p.category === 'Figuras 2D' ? /× ([\d,]+) ×/ : /× ([\d,]+) cm/)?.[1];
        const desc = kit ? `Arma ${p.name} con ${count} mini bloques.${height ? ' La figura mide '+height+' cm de alto.' : ''} Tiempo estimado de armado: ${time(p.buildHours)}. Incluye piezas y guía digital.` :
            p.isPack ? p.name + ' incluye ' + p.packItems.map(i=>i.name).join(', ') + '.' : p.description || p.name;
        const schema = {'@context':'https://schema.org','@type':'Product',name:p.name,description:desc,
            image:pics,category:p.category,url:base+productPath(p),
            offers:{'@type':'Offer',url:base+productPath(p),price:p.price,priceCurrency:config.moneda}};
        const members = p.isPack ? p.packItems.map(i => memberById.get(i.id)).filter(Boolean) : [];
        const related = categories.filter(t => tags(p).includes(t));
        const gallery = pics.map((src,i)=>`<a href="${esc(src)}"><img src="${esc(src)}" alt="${esc(alt(p,i))}"></a>`).join('');
        const content = `<article><div class="photos">${gallery}</div>
<section><small>${esc(kind(p))} · ${esc(p.category)}</small>
<h1>${esc(p.name)}</h1><strong>${money(p.price)} CLP${p.type==='2'?' por pieza':''}</strong>
<p>${esc(desc)}</p>
${p.isPack ? '<p>'+esc(p.description || '')+'</p>' : ''}
${members.length ? '<nav aria-label="Figuras del pack">'+members.map(itemLink).join(' ')+'</nav>' : ''}
${p.isPack && p.pieces ? '<p>'+count+' piezas · '+time(p.buildHours)+' de armado estimado</p>' : ''}
${specs.length ? '<ul>'+specs.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>' : ''}
${p.extraDescription ? '<p>'+esc(p.extraDescription)+'</p>' : ''}
<a class="cta" href="../../?producto=${p.slug}">${kit?'Elegir kit o plantilla':'Ver opciones de compra'}</a>
<p class="note">Completa tu pedido por WhatsApp desde el carrito.</p>
${related.length ? '<nav aria-label="Categorías">'+links(related)+'</nav>' : ''}
</section></article>`;
        page(productPath(p),title,desc,content,pics,schema);
    }
    for (const t of [...categories,null]) {
        const group = products.filter(p => !t || tags(p).includes(t));
        const name = t || 'Todas las figuras';
        const intro = descriptions[t] || 'Busca tu próxima figura por categoría o recorre todos los kits, packs y accesorios de Pixchile.';
        const cards = group.map(p => `<a href="../../${productPath(p)}"><img loading="lazy" src="${esc(images(p)[0])}" alt="${esc(alt(p,0))}"><b>${esc(p.name)}</b><span>${money(p.price)}${p.type==='2'?' por pieza':''}</span></a>`).join('');
        page(t ? categoryPath(t) : 'categorias/todas/',name+' · Mini bloques en Chile',intro,
            `<h1>${esc(name)}</h1><p>${esc(intro)}</p>${t?'':'<nav aria-label="Colecciones">'+links(categories)+'</nav>'}<div class="grid">${cards}</div>`,
            images(group[0]));
    }
    fs.writeFileSync(path.join(out,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${entries.join('\n')}
</urlset>\n`);
}
module.exports = generate;
