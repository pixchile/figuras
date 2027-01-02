import {cpSync,readFileSync,writeFileSync,copyFileSync} from 'node:fs';

// Solo se modifica la copia publicada por Cloudflare.
cpSync('docs','dist',{recursive:true});

// Publicar las páginas exportadas con el dominio de la tienda.
// El visor y sus imágenes permanecen en pixchile.github.io/pix-guias/.
const origin = 'https://figuras-6it.pages.dev';
const rewrite = text => text.replaceAll('https://pixchile.github.io/figuras/', origin + '/');
const config = JSON.parse(readFileSync('dist/config.json','utf8'));
config.siteUrl = origin;
writeFileSync('dist/config.json', JSON.stringify(config,null,2));

const sitemap = rewrite(readFileSync('dist/sitemap.xml','utf8'));
const pages = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
if (!pages.includes(origin + '/')) throw Error('Falta la portada en sitemap.xml');
for (const url of pages) {
    const {pathname} = new URL(url);
    if (url !== origin + pathname || !pathname.endsWith('/')) throw Error('URL de tienda inválida: ' + url);
    const file = 'dist' + pathname + 'index.html';
    const page = rewrite(readFileSync(file,'utf8'));
    if (!page.includes('<link rel="canonical" href="' + url + '">')) {
        throw Error('Revisar URL canónica de ' + file);
    }
    writeFileSync(file,page);
}
writeFileSync('dist/sitemap.xml',sitemap);
writeFileSync('dist/robots.txt','User-agent: *\nAllow: /\n\nSitemap: ' + origin + '/sitemap.xml\n');

const html = readFileSync('dist/index.html','utf8');
if (!html.includes('onclick="checkout()"') || !html.includes('</body>')) throw Error('Revisar carrito');
writeFileSync('dist/index.html',html.replace('Finalizar Compra','Pedir por WhatsApp')
    .replace('</body>','<script src="/pix-paypal.js?v=modos1"></script>\n</body>'));
copyFileSync('paypal/client.js','dist/pix-paypal.js');
writeFileSync('dist/_routes.json',JSON.stringify({version:1,include:['/api/paypal'],exclude:[]}));