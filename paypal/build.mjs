import {cpSync,readFileSync,writeFileSync,copyFileSync} from 'node:fs';

// Solo se modifica la copia publicada por Cloudflare.
cpSync('docs','dist',{recursive:true});
const html = readFileSync('docs/index.html','utf8')
    .replaceAll('https://pixchile.github.io/figuras/', 'https://figuras-6it.pages.dev/');
if (!html.includes('onclick="checkout()"') || !html.includes('</body>')) throw Error('Revisar carrito');
writeFileSync('dist/index.html',html.replace('Finalizar Compra','Pedir por WhatsApp')
    .replace('</body>','<script src="/pix-paypal.js?v=modos1"></script>\n</body>'));
copyFileSync('paypal/client.js','dist/pix-paypal.js');
writeFileSync('dist/_routes.json',JSON.stringify({version:1,include:['/api/paypal'],exclude:[]}));