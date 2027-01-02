import {cpSync,readFileSync,writeFileSync,copyFileSync} from 'node:fs';

// Solo se modifica la copia publicada por Cloudflare.
cpSync('docs','dist',{recursive:true});
const html = readFileSync('docs/index.html','utf8');
if (!html.includes('onclick="checkout()"') || !html.includes('</body>')) throw Error('Revisar carrito');
writeFileSync('dist/index.html',html.replace('Finalizar Compra','Pedir por WhatsApp')
    .replace('</body>','<script src="/pix-paypal.js?v=recuperar2"></script>\n</body>'));
copyFileSync('paypal/client.js','dist/pix-paypal.js');
writeFileSync('dist/_routes.json',JSON.stringify({version:1,include:['/api/paypal'],exclude:[]}));