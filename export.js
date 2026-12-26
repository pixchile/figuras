// ============================================================================
// export.js — Generador de sitio estático para GitHub Pages
// ============================================================================
// Uso: node export.js
// Resultado: carpeta docs/ lista para subir a GitHub Pages
//
// Genera docs/productos/{slug}/index.html por cada producto,
// con datos embebidos y meta tags / schema markup propios.
//
// El escaneo de productos vive en scanner.js (compartido con server.js).
// ============================================================================

const fs   = require('fs');
const path = require('path');
const { scanProducts, readPacksFile, resolvePacks, DEFAULT_IGNORE_ITEMS } = require('./scanner');

const ROOT     = __dirname;
const OUT_DIR  = path.join(ROOT, 'docs');
const CONFIG_FILE = path.join(ROOT, 'config.json');
const IGNORE_ITEMS = DEFAULT_IGNORE_ITEMS;

// ─── CONFIG ─────────────────────────────────────────────────────────────────

let config = { tipos: {} };
try {
    if (fs.existsSync(CONFIG_FILE)) {
        config = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    }
} catch (e) {
    console.warn('⚠️  No se pudo leer config.json');
}

// ─── COPY HELPERS ────────────────────────────────────────────────────────────

function copyFileSync(src, dest) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
}

function copyDirSync(src, dest) {
    if (!fs.existsSync(src)) return;
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
        const srcPath  = path.join(src, entry.name);
        const destPath = path.join(dest, entry.name);
        if (entry.isDirectory()) {
            copyDirSync(srcPath, destPath);
        } else if (entry.isFile() && /\.(jpg|jpeg|png|gif|webp|svg|ico)$/i.test(entry.name)) {
            fs.copyFileSync(srcPath, destPath);
        }
    }
}

/**
 * Borra una carpeta de forma confiable.
 * En Windows, fs.rmSync puede fallar en silencio (sin lanzar error) según el
 * entorno; por eso se verifica y se cae a un borrado manual con unlink/rmdir.
 */
function removeDirSync(dir) {
    if (!fs.existsSync(dir)) return;

    try {
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch (e) {
        // sigue el fallback
    }

    if (!fs.existsSync(dir)) return;

    const walk = target => {
        for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
            const full = path.join(target, entry.name);
            if (entry.isDirectory()) walk(full);
            else fs.unlinkSync(full);
        }
        fs.rmdirSync(target);
    };
    walk(dir);
}

// ─── SEO: GENERACIÓN DE PÁGINAS POR PRODUCTO ─────────────────────────────────

/**
 * Convierte un nombre de producto en un slug URL-amigable.
 * Ej: "Silla Gamer Pro - Azul" → "silla-gamer-pro-azul"
 */
function slugify(text) {
    return text
        .toLowerCase()
        .normalize('NFD')                        // descomponer acentos
        .replace(/[\u0300-\u036f]/g, '')         // eliminar marcas diacríticas
        .replace(/[^a-z0-9\s-]/g, '')            // solo letras, números, espacios y guiones
        .trim()
        .replace(/\s+/g, '-')                    // espacios → guiones
        .replace(/-+/g, '-');                    // colapsar guiones dobles
}

// ─── MAIN EXPORT ────────────────────────────────────────────────────────────

async function main() {
    console.log('\n🚀 Iniciando exportación estática...\n');

    const snapshotPath = path.join(OUT_DIR, 'kits.json');
    let snapshot = fs.existsSync(snapshotPath) ? JSON.parse(fs.readFileSync(snapshotPath, 'utf8')) : null;
    try {
        snapshot = await require('./catalogo').load();
    } catch (error) {
        if (!snapshot) throw error;
        console.warn('Se usa la copia local de kits', error.message);
    }
    const baseProducts = scanProducts(ROOT, config, IGNORE_ITEMS, snapshot);
    const packs = resolvePacks(baseProducts, readPacksFile(ROOT));
    // 1. Limpiar y recrear docs/
    if (fs.existsSync(OUT_DIR)) {
        removeDirSync(OUT_DIR);
        console.log('🗑️  docs/ anterior eliminada.');
    }
    fs.mkdirSync(OUT_DIR, { recursive: true });

    // 2. Escanear productos y resolver packs
    console.log('📦 Escaneando productos...');
    const products = [...packs, ...baseProducts];
    console.log(`   ✅ ${baseProducts.length} producto(s) y ${packs.length} pack(s) encontrados.\n`);

    // 3. Normalizar rutas de imágenes a relativas (sin / inicial)
    // GitHub Pages sirve desde /tu-repo/, no desde /, así que rutas absolutas no funcionan
    const fixPath = p => (p ? p.replace(/^\/+/, '') : p);
    products.forEach(product => {
        product.images      = (product.images      || []).map(fixPath);
        product.mainImage   =  fixPath(product.mainImage);
        product.allVariants = (product.allVariants  || []).map(fixPath);
        if (product.variantImage) product.variantImage = fixPath(product.variantImage);
        if (Array.isArray(product.packItems)) {
            product.packItems.forEach(item => {
                item.images    = (item.images || []).map(fixPath);
                item.mainImage = fixPath(item.mainImage);
            });
        }
    });

    copyFileSync(path.join(ROOT, 'etiquetas.json'), path.join(OUT_DIR, 'etiquetas.json'));
    fs.writeFileSync(snapshotPath, JSON.stringify(snapshot));
    // Conservar la verificación de Google Search Console al regenerar docs/.
    copyFileSync(path.join(ROOT, 'google52af30351ffbe89e.html'), path.join(OUT_DIR, 'google52af30351ffbe89e.html'));

    // 3b. Escribir products.json y config.json en docs/
    fs.writeFileSync(path.join(OUT_DIR, 'products.json'), JSON.stringify(products, null, 2), 'utf8');
    fs.writeFileSync(path.join(OUT_DIR, 'config.json'),   JSON.stringify(config,   null, 2), 'utf8');
    console.log('📄 products.json y config.json generados.');

    // 4. Copiar styles.css
    copyFileSync(path.join(ROOT, 'styles.css'), path.join(OUT_DIR, 'styles.css'));

    // 5. Copiar script.js y banner.js
    copyFileSync(path.join(ROOT, "catalogo.js"), path.join(OUT_DIR, "catalogo.js"));
    copyFileSync(path.join(ROOT, 'script.js'),  path.join(OUT_DIR, 'script.js'));
    copyFileSync(path.join(ROOT, 'banner.js'),  path.join(OUT_DIR, 'banner.js'));
    console.log('📄 script.js y banner.js copiados.');

    // 6. Copiar index.html asegurando que window.STATIC_MODE esté presente
    let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    if (!html.includes('window.STATIC_MODE')) {
        html = html.replace(
            '<script src="./banner.js"></script>',
            '<script>window.STATIC_MODE = true;</script>\n    <script src="./banner.js"></script>'
        );
    }
    html = html.replace('href="styles.css"', 'href="./styles.css"');
    fs.writeFileSync(path.join(OUT_DIR, 'index.html'), html, 'utf8');
    console.log('📄 index.html copiado (modo estático activado).');

    // 7. Copiar carpetas de productos (imágenes)
    const imageExts = new Set(['.jpg', '.jpeg', '.png', '.gif', '.svg', '.webp', '.ico']);
    let copiedFolders = 0;
    let copiedImages  = 0;

    for (const entry of fs.readdirSync(ROOT, { withFileTypes: true })) {
        if (IGNORE_ITEMS.includes(entry.name) || !entry.isDirectory()) continue;
        const src  = path.join(ROOT, entry.name);
        const dest = path.join(OUT_DIR, entry.name);
        copyDirSync(src, dest);
        copiedFolders++;

        const countImages = (dir) => {
            if (!fs.existsSync(dir)) return 0;
            let count = 0;
            for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
                if (f.isDirectory()) count += countImages(path.join(dir, f.name));
                else if (imageExts.has(path.extname(f.name).toLowerCase())) count++;
            }
            return count;
        };
        copiedImages += countImages(src);
    }
    console.log(`🖼️  ${copiedFolders} carpeta(s) copiada(s) con ${copiedImages} imagen(es).\n`);

    // 8b. Copiar carpeta banner/ y archivos sueltos de imagen en la raíz
    const bannerSrc = path.join(ROOT, 'banner');
    if (fs.existsSync(bannerSrc)) {
        copyDirSync(bannerSrc, path.join(OUT_DIR, 'banner'));
        console.log('🖼️  Carpeta banner/ copiada.');
    } else {
        console.warn('⚠️  No se encontró la carpeta banner/ — el banner no tendrá imágenes.');
    }

    const packsSrc = path.join(ROOT, 'packs');
    if (fs.existsSync(packsSrc)) {
        copyDirSync(packsSrc, path.join(OUT_DIR, 'packs'));
        console.log('🖼️  Carpeta packs/ copiada.');
    }

    const rootImageExts = new Set(['.jpg', '.jpeg', '.png', '.gif', '.svg', '.webp', '.ico']);
    const rootIgnore    = new Set(IGNORE_ITEMS);
    for (const entry of fs.readdirSync(ROOT, { withFileTypes: true })) {
        if (entry.isDirectory() || rootIgnore.has(entry.name)) continue;
        const ext = path.extname(entry.name).toLowerCase();
        if (rootImageExts.has(ext)) {
            const src  = path.join(ROOT, entry.name);
            const dest = path.join(OUT_DIR, entry.name);
            fs.copyFileSync(src, dest);
            console.log(`🖼️  Archivo raíz copiado: ${entry.name}`);
        }
    }

    // ── Generar páginas HTML individuales por producto (SEO) ─────────────────
    console.log('\n🔍 Generando páginas individuales de producto (SEO)...');

    // Rastrear slugs para detectar duplicados
    const usedSlugs = new Map();

    const productosDir = path.join(OUT_DIR, 'productos');
    fs.mkdirSync(productosDir, { recursive: true });

    for (const product of products) {
        let slug = product.slug || slugify(product.name);

        // Resolver duplicados agregando un sufijo numérico
        if (usedSlugs.has(slug)) {
            const count = usedSlugs.get(slug) + 1;
            usedSlugs.set(slug, count);
            slug = `${slug}-${count}`;
        } else {
            usedSlugs.set(slug, 1);
        }

        // Guardar el slug en el producto para que products.json lo incluya
        product.slug = slug;

    }

    copyFileSync(path.join(ROOT, 'seo.css'), path.join(OUT_DIR, 'seo.css'));
    require('./seo')(OUT_DIR, products, config);
    fs.writeFileSync(path.join(OUT_DIR, 'products.json'), JSON.stringify(products, null, 2), 'utf8');

    // 8. Resumen
    console.log('╔═══════════════════════════════════════════════════╗');
    console.log('║  ✅ Exportación completada                         ║');
    console.log('║                                                   ║');
    console.log('║  Archivos generados en: docs/                     ║');
    console.log('║  Páginas de producto:   docs/productos/           ║');
    console.log('║  Sitemap:               docs/sitemap.xml          ║');
    console.log('║                                                   ║');
    console.log('║  Próximos pasos:                                  ║');
    console.log('║  1. git add docs/                                 ║');
    console.log('║  2. git commit -m "Exportar sitio estático"       ║');
    console.log('║  3. git push                                      ║');
    console.log('║                                                   ║');
    console.log('║  En GitHub → Settings → Pages:                   ║');
    console.log('║  Source: "Deploy from a branch"                  ║');
    console.log('║  Branch: main / docs                             ║');
    console.log('╚═══════════════════════════════════════════════════╝\n');
}

main();
