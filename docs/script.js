let allProducts = [];
// Los kits recién añadidos pueden aparecer antes de la próxima exportación estática.
let publishedSlugs = new Set();
function productLink(product) {
    return window.STATIC_MODE && publishedSlugs.has(product.slug)
        ? './productos/' + encodeURIComponent(product.slug) + '/'
        : '?producto=' + encodeURIComponent(product.slug || product.id);
}
let cart = []; // ✅ CARRITO DE COMPRAS
let config = { tipos: {} }; // ✅ Configuración cargada desde el servidor

// ✅ CARGAR CARRITO DEL ALMACENAMIENTO LOCAL
function loadCart() {
    const savedCart = localStorage.getItem('shoppingCart');
    if (savedCart) {
        cart = JSON.parse(savedCart);
        updateCartUI();
    }
}

// ✅ GUARDAR CARRITO EN ALMACENAMIENTO LOCAL
function saveCart() {
    localStorage.setItem('shoppingCart', JSON.stringify(cart));
}

// ✅ AGREGAR PRODUCTO AL CARRITO
function addToCart(productId, customPrice = null, customName = null) {
    const product = allProducts.find(p => p.id === productId);
    if (!product) return;

    const priceToUse = customPrice !== null ? customPrice : product.price;
    const nameToUse = customName !== null ? customName : product.name;

    // Para tipo 2, necesitamos un ID único que incluya la imagen de la variante
    let uniqueId = product.id;
    if (product.type === '2') {
        // Usar la imagen principal del producto (Standard cuando se agrega desde la página principal)
        uniqueId = `${product.id}-${product.mainImage}`;
    }

    // Verificar si el producto ya está en el carrito
    const existingItem = cart.find(item => {
        if (product.type === '2') {
            // Para tipo 2, comparar por uniqueId (incluye imagen) y precio
            return item.uniqueId === uniqueId && item.price === priceToUse;
        } else {
            // Para otros tipos, comparar por ID y precio
            return item.id === productId && item.price === priceToUse;
        }
    });

    if (existingItem) {
        existingItem.quantity++;
    } else {
        const cartItem = {
            uniqueId: uniqueId,
            id: product.id,
            name: nameToUse,
            price: priceToUse,
            image: product.mainImage,
            category: product.category,
            quantity: 1
        };

        // Agregar información específica por tipo
        if (product.type === '1') {
            cartItem.type = '1';
        } else if (product.type === '2') {
            cartItem.type = '2';
            cartItem.unitMultiplier = 1;
            cartItem.basePrice = product.price;
            cartItem.variantName = product.variableName || "Standard";
            cartItem.variantImage = product.mainImage;
        } else if (product.type === '3') {
            cartItem.type = '3';
        }

        if (product.isPack) {
            cartItem.type = 'pack';
            cartItem.isPack = true;
            cartItem.isDigital = product.isDigital === true;
            cartItem.packItems = (product.packItems || []).map(item => item.name);
        }

        cart.push(cartItem);
    }

    saveCart();
    updateCartUI();
    showCartNotification(nameToUse);
}

// ✅ NUEVO: AGREGAR SÓLO PLANTILLA DIGITAL (TIPO 1)
function addTemplateOnly(productId) {
    const product = allProducts.find(p => p.id === productId);
    if (!product) return;

    // Verificar que sea tipo 1
    if (product.type !== '1') return;

    // ✅ APLICAR REDONDEO A 90 AL PRECIO DE PLANTILLA
    const templatePrice = roundTo90(config.tipos['1']?.precioPlantillaDigital ?? 1990);
    const templateName = `Sólo Plantilla - ${product.name}`;

    // Verificar si ya existe este producto con precio de plantilla
    const existingItem = cart.find(item =>
        item.id === productId &&
        item.name === templateName &&
        item.price === templatePrice
    );

    if (existingItem) {
        existingItem.quantity++;
    } else {
        cart.push({
            uniqueId: `${productId}-template`,
            id: product.id,
            name: templateName,
            price: templatePrice,
            image: product.mainImage,
            category: product.category,
            quantity: 1,
            isTemplateOnly: true,
            type: '1'
        });
    }

    saveCart();
    updateCartUI();
    showCartNotification(templateName);
}

// ✅ ELIMINAR PRODUCTO DEL CARRITO
function removeFromCart(productId, price = null, uniqueId = null) {
    if (uniqueId) {
        cart = cart.filter(item => item.uniqueId !== uniqueId);
    } else if (price !== null) {
        cart = cart.filter(item => !(item.id === productId && item.price === price));
    } else {
        cart = cart.filter(item => item.id !== productId);
    }
    saveCart();
    updateCartUI();
}

// ✅ ACTUALIZAR CANTIDAD
function updateQuantity(productId, change, price = null, uniqueId = null) {
    let item;
    if (uniqueId) {
        item = cart.find(item => item.uniqueId === uniqueId);
    } else if (price !== null) {
        item = cart.find(item => item.id === productId && item.price === price);
    } else {
        item = cart.find(item => item.id === productId);
    }
    if (!item) return;

    item.quantity += change;

    if (item.quantity <= 0) {
        removeFromCart(productId, price, uniqueId);
    } else {
        saveCart();
        updateCartUI();
    }
}

// ✅ VACIAR CARRITO
function clearCart() {
    if (cart.length === 0) return;
    
    if (confirm('¿Estás seguro de que quieres vaciar el carrito?')) {
        cart = [];
        saveCart();
        updateCartUI();
    }
}

// ✅ ACTUALIZAR UI DEL CARRITO
function updateCartUI() {
    const cartCount = document.getElementById('cartCount');
    const cartItems = document.getElementById('cartItems');
    const cartTotal = document.getElementById('cartTotal');
    const emptyCartMessage = document.getElementById('emptyCartMessage');
    const cartFooter = document.getElementById('cartFooter');
    
    // Contar items totales
    const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
    cartCount.textContent = totalItems;
    
    // Mostrar/ocultar badge
    const cartBadge = document.querySelector('.cart-badge');
    if (totalItems > 0) {
        cartBadge.style.display = 'flex';
    } else {
        cartBadge.style.display = 'none';
    }
    
    // Actualizar contenido del carrito
    if (cart.length === 0) {
        emptyCartMessage.style.display = 'block';
        cartFooter.style.display = 'none';
        cartItems.innerHTML = '';
    } else {
        emptyCartMessage.style.display = 'none';
        cartFooter.style.display = 'block';
        
        cartItems.innerHTML = cart.map(item => {
            // Calcular precio total por item
            const itemTotal = item.price * item.quantity;
            
            // Mostrar información adicional para tipo 2
            const variantInfo = item.variantName ? 
                `<p class="cart-item-variant">Variante: ${item.variantName}</p>` : '';
            
            const quantityInfo = item.displayQuantity ? 
                `<span class="cart-item-units">${item.displayQuantity} unidad(es)</span>` : '';

            const packInfo = item.isPack && Array.isArray(item.packItems)
                ? `<p class="cart-item-pack">Incluye: ${item.packItems.join(', ')}</p>` : '';

            return `
                <div class="cart-item">
                    <img src="${item.image}" alt="${item.name} en el carrito" class="cart-item-image">
                    <div class="cart-item-details">
                        <h4 class="cart-item-name">${item.name}</h4>
                        <p class="cart-item-category">${item.category}</p>
                        ${variantInfo}
                        ${packInfo}
                        <p class="cart-item-price">${formatPrice(itemTotal)}</p>
                        ${quantityInfo}
                    </div>
                    <div class="cart-item-controls">
                        <div class="quantity-controls">
                            <button onclick="updateQuantity('${item.id}', -1, ${item.price}, '${item.uniqueId}')" class="qty-btn">−</button>
                            <span class="quantity">${item.quantity}</span>
                            <button onclick="updateQuantity('${item.id}', 1, ${item.price}, '${item.uniqueId}')" class="qty-btn">+</button>
                        </div>
                        <button onclick="removeFromCart('${item.id}', ${item.price}, '${item.uniqueId}')" class="remove-btn" title="Eliminar">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <line x1="18" y1="6" x2="6" y2="18"></line>
                                <line x1="6" y1="6" x2="18" y2="18"></line>
                            </svg>
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    }
    
    // Calcular subtotal y total final.
    // El envío corre a cargo del comprador, por lo que no se suma al total.
    const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const physicalSubtotal = cart
        .filter(item => !isDigitalItem(item))
        .reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const grandTotal = subtotal;

    // Subtotal
    const cartSubtotalEl = document.getElementById('cartSubtotal');
    if (cartSubtotalEl) cartSubtotalEl.textContent = formatPrice(subtotal);

    // Fila de envío: oculta si el carrito es 100% digital
    const shippingRow = document.getElementById('cartShippingRow');
    if (shippingRow) {
        shippingRow.style.display = physicalSubtotal > 0 ? '' : 'none';
    }

    // Total final
    cartTotal.textContent = formatPrice(grandTotal);
}

// ✅ TOGGLE CARRITO (MINIMIZAR/MAXIMIZAR)
function toggleCart() {
    const cartPanel = document.getElementById('cartPanel');
    cartPanel.classList.toggle('minimized');
    
    const toggleIcon = document.querySelector('.cart-toggle-icon');
    if (cartPanel.classList.contains('minimized')) {
        toggleIcon.innerHTML = '▲';
    } else {
        toggleIcon.innerHTML = '▼';
    }
}

// ✅ NOTIFICACIÓN AL AGREGAR AL CARRITO
function showCartNotification(productName) {
    const notification = document.createElement('div');
    notification.className = 'cart-notification';
    notification.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
        <span>Agregado al carrito: ${productName}</span>
    `;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.classList.add('show');
    }, 10);
    
    setTimeout(() => {
        notification.classList.remove('show');
        setTimeout(() => {
            notification.remove();
        }, 300);
    }, 2000);
}

// ✅ PROCESAR COMPRA - ENVIAR A WHATSAPP
function checkout() {
    if (cart.length === 0) return;

    const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

    // Construir mensaje para WhatsApp
    let message = encodeURIComponent(`🛒 *NUEVA COMPRA*\n\n`);
    message += encodeURIComponent(`*Lista de productos:*\n`);
    message += encodeURIComponent(`─────────────────\n`);

    cart.forEach((item, index) => {
        const itemSubtotal = item.price * item.quantity;
        message += encodeURIComponent(`${index + 1}. ${item.name}\n`);
        message += encodeURIComponent(`   • Precio: ${formatPrice(item.price)}\n`);
        message += encodeURIComponent(`   • Cantidad: ${item.quantity}\n`);
        if (item.variantName) {
            message += encodeURIComponent(`   • Variante: ${item.variantName}\n`);
        }
        if (item.isPack && Array.isArray(item.packItems)) {
            message += encodeURIComponent(`   • Incluye: ${item.packItems.join(', ')}\n`);
        }
        message += encodeURIComponent(`   • Subtotal: ${formatPrice(itemSubtotal)}\n`);
        message += encodeURIComponent(`─────────────────\n`);
    });

    const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const physicalSubtotal = cart
        .filter(item => !isDigitalItem(item))
        .reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const grandTotal = subtotal;

    message += encodeURIComponent(`📦 *Total de artículos:* ${itemCount}\n`);
    message += encodeURIComponent(`💵 *Subtotal:* ${formatPrice(subtotal)}\n`);

    // El envío corre a cargo del comprador
    if (physicalSubtotal > 0) {
        message += encodeURIComponent(`🚚 *Envío:* A cargo del comprador\n`);
    }

    message += encodeURIComponent(`💰 *TOTAL A PAGAR:* ${formatPrice(grandTotal)}\n\n`);
    message += encodeURIComponent(`Por favor confirmar disponibilidad. Gracias! 🙏`);

    // Obtener número de WhatsApp desde la configuración
    const phoneNumber = config.whatsapp?.numero || '56954678849';

    // Abrir WhatsApp con el mensaje
    window.open(`https://wa.me/${phoneNumber}?text=${message}`, '_blank');

    // Opcional: Vaciar el carrito después de enviar a WhatsApp
    // clearCart();
}

async function loadProducts() {
    const grid = document.getElementById('productsGrid');
    // ✅ MODO ESTÁTICO: usar products.json si window.STATIC_MODE está activo
    const endpoint = window.STATIC_MODE ? './products.json' : '/api/products';
    try {
        const kits = Promise.all([catalogoPix.load(), fetch('./etiquetas.json').then(r => r.json())]).catch(() => null);
        const response = await fetch(endpoint);
        if (!response.ok) throw new Error('Error al cargar productos');
        allProducts = await response.json();
        publishedSlugs = new Set(allProducts.map(p => p.slug).filter(Boolean));
        const latest = await kits;
        if (latest) {
            try {
                allProducts = catalogoPix.merge(allProducts, latest[0], config, roundTo90, latest[1]);
            } catch (error) {
                console.warn("Se usa el catálogo local", error);
            }
        }
        populateCategories();
        filterProducts();
        grid.classList.remove('loading');
        grid.classList.add('loaded');

        // ── Abrir producto desde URL (?producto=slug) ──────────────────────
        // Las páginas individuales redirigen a ../../?producto=slug,
        // y aquí detectamos ese parámetro para abrir el modal automáticamente.
        const params = new URLSearchParams(window.location.search);
        const slug   = params.get('producto');
        if (slug) {
            const match = allProducts.find(p => p.slug === slug);
            if (match) {
                setTimeout(() => showProductDetails(match.id), 80);
            }
            // Limpiar la URL para que no quede el parámetro visible
            window.history.replaceState(null, '', window.location.pathname);
        }
        // ──────────────────────────────────────────────────────────────────

    } catch (error) {
        console.error('Error:', error);
        grid.innerHTML = `<div class="no-results"><p>Error al cargar los productos.</p></div>`;
        grid.classList.remove('loading');
    }
}

function formatPrice(price) {
    return '$' + Math.round(price).toLocaleString('es-CL');
}

// Los productos digitales (plantillas) no pagan envío
function isDigitalItem(item) {
    return item.isDigital === true || item.isTemplateOnly === true || item.type === '3';
}

// ─── ALT TEXT CENTRALIZADO ───────────────────────────────────────────────────
// Usa el campo altText del JSON si existe; si no, genera uno automático.
function getAltText(product, context = 'card', index = null) {
    if (product.altText) return product.altText;
    const base = product.name || 'Producto';
    const typeName = product.typeName || '';
    switch (context) {
        case 'card':
            return typeName ? `${base} - ${typeName}` : base;
        case 'carousel':
            return index !== null ? `${base} - imagen ${index + 1}` : base;
        case 'variant':
            return product.variableName ? `${base} - ${product.variableName}` : base;
        case 'cart':
            return `${base} en el carrito`;
        default:
            return base;
    }
}

// ✅ NUEVO: Redondear precio hacia arriba para que termine en 90
// Ejemplo: 1718 → 1790, 1700 → 1790, 1750 → 1790
function roundTo90(price) {
    // Si ya termina en 90 (múltiplo de 10 donde el dígito de decenas es 9), dejar como está
    // 1790, 1890, 1990, etc.
    if (price % 10 === 0 && Math.floor(price / 10) % 10 === 9) {
        return price;
    }

    // Si el precio es menor a 90, retornar 90
    if (price < 90) {
        return 90;
    }

    // Calcular el siguiente número que termine en 90
    // Encontrar el siguiente múltiplo de 10
    let nextTen = Math.ceil(price / 10) * 10;
    // Asegurar que termine en 90 (no en 00)
    if (nextTen % 100 === 0) {
        nextTen += 90;
    } else {
        nextTen = Math.floor(nextTen / 100) * 100 + 90;
    }
    return nextTen;
}

const favoriteKey = 'pixchile.favorites.v1';
let favorites = new Set();
let onlyFavorites = false;

function loadFavorites() {
    try {
        const values = JSON.parse(localStorage.getItem(favoriteKey) || '[]');
        if (Array.isArray(values)) favorites = new Set(values);
    } catch {
        // Si el navegador impide el almacenamiento, usar la sesión actual.
    }
}

function favoriteButton(id, name) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'favorite';
    function refresh() {
        const saved = favorites.has(id);
        button.textContent = saved ? '♥' : '♡';
        button.title = (saved ? 'Quitar de favoritos: ' : 'Guardar en favoritos: ') + name;
        button.setAttribute('aria-label', button.title);
        button.setAttribute('aria-pressed', String(saved));
    }
    refresh();
    button.onclick = () => {
        if (favorites.has(id)) favorites.delete(id);
        else favorites.add(id);
        try { localStorage.setItem(favoriteKey, JSON.stringify([...favorites])); }
        catch { console.warn('Favoritos disponibles solo en esta sesión'); }
        refresh();
        if (onlyFavorites || button.closest('.modal-title-row')) filterProducts();
    };
    return button;
}

function hasAssembly(p) {
    return (p.type === '1' || p.isPack) && p.pieces > 0 && !isDigitalItem(p);
}

function assemblyInfo(choices) {
    if (!hasAssembly(choices[0])) return '';
    const pieces = choices.map(p => p.pieces);
    const hours = choices.map(p => p.buildHours ?? Math.round(p.pieces / 300));
    const range = (values, format) => {
        const low = Math.min(...values), high = Math.max(...values);
        return low === high ? format(low) : format(low) + '–' + format(high);
    };
    const time = Math.max(...hours) === 0 ? 'Menos de 1 h' : '≈ ' + range(hours, n => n || '&lt;1') + ' h';
    return '<div class="assembly"><span>' + range(pieces, n => n.toLocaleString('es-CL')) +
        ' piezas</span> <span>' + time + '</span></div>';
}

function createProductCard(product, choices = [product]) {
    const card = document.createElement('article');
    card.className = 'product-card';
    card.setAttribute('data-category', product.category);
    card.setAttribute('data-id', product.id);

    // ✅ IMAGEN CLICKEABLE CON OVERLAY «VER DETALLES» + BOTÓN AGREGAR AL CARRITO
    // ✅ MOSTRAR VARIABLE SI ES UNA VARIANTE
    const variableBadge = product.isVariable
        ? `<span class="variable-badge">${product.variableName}</span>`
        : '';

    // ✅ MOSTRAR BOTÓN EXTRA PARA TIPO 1
    const templateButton = product.type === '1'
        ? `<button class="add-to-cart-btn template-btn" onclick="event.stopPropagation(); addTemplateOnly('${product.id}')">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                <polyline points="14 2 14 8 20 8"></polyline>
                <line x1="16" y1="13" x2="8" y2="13"></line>
                <line x1="16" y1="17" x2="8" y2="17"></line>
            </svg>
            ${formatPrice(roundTo90(config.tipos['1']?.precioPlantillaDigital ?? 1990))} - Plantilla Digital
           </button>`
        : '';

    // ✅ APLICAR REDONDEO A 90 PARA TIPO 1
    const displayPrice = product.type === '1' ? roundTo90(product.price) : product.price;

    const packBadge = product.isPack
        ? `<span class="pack-badge">Pack</span>`
        : '';

    const priceOldHtml = product.isPack && product.regularPrice > product.price
        ? `<span class="price-old">${formatPrice(product.regularPrice)}</span>`
        : '';

    const savingsHtml = product.isPack && product.savings > 0
        ? `<p class="product-savings">Ahorras ${formatPrice(product.savings)}</p>`
        : '';

    card.innerHTML = `
        <a class="product-image-wrapper" href="${productLink(product)}"
           aria-label="Ver detalles de ${getAltText(product, 'card')}">
            <img src="${product.mainImage}"
                 alt="${getAltText(product, 'card')}"
                 class="product-image"
                 width="280"
                 height="250"
                 loading="lazy"
                 decoding="async">
            <div class="image-overlay" aria-hidden="true">
                <span class="overlay-text">Ver Detalles</span>
            </div>
            ${packBadge}
            ${variableBadge}
        </a>
        <div class="product-info">
            <h3 class="product-name">${product.name}</h3>
            <span class="product-category">${product.category}</span>
            ${assemblyInfo(choices)}
            <div class="product-price">${priceOldHtml}${formatPrice(displayPrice)}</div>
            ${savingsHtml}
            <button class="add-to-cart-btn" onclick="event.stopPropagation(); addToCart('${product.id}')">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                    <circle cx="9" cy="21" r="1"></circle>
                    <circle cx="20" cy="21" r="1"></circle>
                    <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
                </svg>
                Agregar al Carrito
            </button>
            ${templateButton}
        </div>
    `;
    card.querySelector('.product-image-wrapper').onclick = event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        showProductDetails(product.id);
    };
    const family = choices.length > 1 && familyOf(product);
    card.append(favoriteButton(family ? 'family:' + family : product.id, family || product.name));
    return card;
}

// Solo agrupar kits en la vitrina. Cada variante conserva su ID y su enlace.
const kitFamilies = [
    ['Ajolote', /^ajolote\b/],
    ['Bonsái', /^bonsai\b/],
    ['Mini Cactus', /^mini cactus\b/],
    ['Pajarito', /^pajarito\b/],
    ['AK 74', /^ak[ -]?74\b/]
];

function familyOf(product) {
    if (product.type !== '1' || product.isPack) return null;
    const name = catalogoPix.normalize(product.name);
    return kitFamilies.find(([, pattern]) => pattern.test(name))?.[0];
}

function groupKits(products) {
    const groups = new Map();
    for (const product of products) {
        const family = familyOf(product);
        const key = family && (!onlyFavorites || favorites.has('family:' + family)) ? family : product;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(product);
    }
    return groups;
}

function variantButtons(choices, selected) {
    const row = document.createElement('div');
    row.className = 'kit-options';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Variantes de ' + familyOf(choices[0]));
    for (const kit of choices) {
        const button = document.createElement('button');
        button.type = 'button';
        button.title = kit.name;
        button.setAttribute('aria-label', kit.name);
        if (selected) button.setAttribute('aria-pressed', String(kit === selected));
        const image = new Image();
        image.alt = '';
        image.loading = 'lazy';
        image.src = kit.mainImage;
        button.append(image);
        button.onclick = () => {
            if (kit === selected) return;
            showProductDetails(kit.id);
            if (selected) {
                const active = document.querySelector('.kit-options [aria-pressed="true"]');
                active.focus({preventScroll: true});
                active.scrollIntoView({block: 'nearest'});
            }
        };
        row.append(button);
    }
    return row;
}

function familyCard(name, choices) {
    const cover = choices[0];
    const prices = choices.map(kit => roundTo90(kit.price));
    const card = createProductCard(cover, choices);
    const image = card.querySelector('.product-image-wrapper');
    image.setAttribute('aria-label', 'Ver variantes de ' + name);
    image.querySelector('.overlay-text').textContent = 'Ver variantes';
    card.querySelector('.product-name').textContent = name;
    const price = card.querySelector('.product-price');
    price.textContent = (new Set(prices).size > 1 ? 'Desde ' : '') + formatPrice(Math.min(...prices));
    card.querySelector('.template-btn').remove();
    const open = card.querySelector('.add-to-cart-btn');
    open.textContent = 'Ver ' + choices.length + ' variantes';
    open.onclick = () => showProductDetails(cover.id);
    open.before(variantButtons(choices.slice(0, 3)));
    return card;
}

function renderProducts(productsToRender) {
    const grid = document.getElementById('productsGrid');
    const groups = groupKits(productsToRender);
    const order = document.getElementById('priceOrder').value;
    const rows = [...groups];
    if (order) {
        const price = row => Math.min(...row[1].map(p => p.price));
        rows.sort((a,b) => (price(a) - price(b)) * (order === 'desc' ? -1 : 1));
    }
    const countEl = document.getElementById('resultCount');
    if (countEl) countEl.textContent = groups.size === 1 ? '1 producto' : groups.size + ' productos';
    grid.innerHTML = '';
    if (!groups.size) {
        grid.innerHTML = onlyFavorites && !favorites.size
            ? '<div class="no-results">Aún no tienes favoritos. Usa el corazón para guardar una figura.</div>'
            : '<div class="no-results">No hay resultados. Prueba a cambiar los filtros.</div>';
        return;
    }
    for (const [name, choices] of rows) {
        grid.append(choices.length > 1 ? familyCard(name, choices) : createProductCard(choices[0]));
    }
}

function populateCategories() {
    const categoryFilter = document.getElementById('categoryFilter');
    const categories = [...new Set(allProducts.flatMap(p => p.tags || [p.category]))].sort((a,b) => a.localeCompare(b, 'es'));
    categoryFilter.innerHTML = '<option value="all">Todas las etiquetas</option>';
    categories.forEach(category => {
        const option = document.createElement('option');
        option.value = category;
        option.textContent = category;
        categoryFilter.appendChild(option);
    });
}

function filterProducts() {
    const searchTerm = catalogoPix.normalize(document.getElementById('searchInput').value);
    const selectedCategory = document.getElementById('categoryFilter').value;
    const budget = Number(document.getElementById('budget').value);
    const level = document.getElementById('difficulty').value;
    const active = [budget, level, document.getElementById('priceOrder').value].filter(Boolean).length;
    document.getElementById('toggleFilters').textContent = active ? 'Filtros (' + active + ')' : 'Filtros';
    const saved = document.getElementById('favoritesOnly');
    saved.setAttribute('aria-pressed', String(onlyFavorites));
    saved.textContent = (onlyFavorites ? '♥' : '♡') + ' Favoritos';
    const filteredProducts = allProducts.filter(product => {
        if (onlyFavorites && !favorites.has(product.id) && !favorites.has('family:' + familyOf(product))) return false;
        if (budget && product.price > budget) return false;
        if (level) {
            if (!hasAssembly(product)) return false;
            const difficulty = product.pieces <= 500 ? 'easy' : product.pieces <= 1000 ? 'medium' : 'hard';
            if (level !== difficulty) return false;
        }
        const packNames = Array.isArray(product.packItems)
            ? product.packItems.map(item => item.name).join(' ')
            : '';
        const haystack = `${product.name} ${product.description || ''} ${packNames}`.toLowerCase();
        const matchesSearch = catalogoPix.normalize(haystack+' '+(product.tags || []).join(' ')).includes(searchTerm);
        const matchesCategory = selectedCategory === 'all' || (product.tags || [product.category]).includes(selectedCategory);
        return matchesSearch && matchesCategory;
    });
    renderProducts(filteredProducts);
}

// ✅ CARRUSEL DE IMÁGENES MEJORADO
let currentImageIndex = 0;

function showProductDetails(productId) {
    const product = allProducts.find(p => p.id === productId);
    if (!product) return;

    window.currentProduct = product;
    currentImageIndex = 0;
    const modalBody = document.getElementById('modalBody');

    // ─── IMAGEN PRINCIPAL ───────────────────────────────────────────────────
    let imagesHtml = '';

    if (product.type === '2') {
        // Tipo 2: imagen única que se actualiza con el selector de variante
        imagesHtml = `
            <div class="single-image-container">
                <img src="${product.mainImage}"
                     alt="${product.name}"
                     class="modal-image modal-image-type2"
                     id="type2MainImage"
                     width="500" height="400" decoding="async">
            </div>
        `;
    } else if (product.images && product.images.length > 1) {
        imagesHtml = `
            <div class="carousel-container">
                <div class="carousel-main">
                    <button class="carousel-btn carousel-prev" onclick="navigateCarousel(-1)" aria-label="Imagen anterior">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="15 18 9 12 15 6"></polyline>
                        </svg>
                    </button>
                    <div class="carousel-image-wrapper">
                        <img src="${product.images[0]}"
                             alt="${product.name}"
                             class="carousel-main-image"
                             id="carouselMainImage"
                             width="500" height="400" decoding="async">
                        <div class="carousel-counter">
                            <span id="currentImageNum">1</span> / ${product.images.length}
                        </div>
                    </div>
                    <button class="carousel-btn carousel-next" onclick="navigateCarousel(1)" aria-label="Imagen siguiente">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="9 18 15 12 9 6"></polyline>
                        </svg>
                    </button>
                </div>
                <div class="carousel-thumbnails">
                    ${product.images.map((img, idx) => `
                        <img src="${img}" alt="${getAltText(product, 'carousel', idx)}"
                             class="carousel-thumbnail ${idx === 0 ? 'active' : ''}"
                             data-index="${idx}" width="80" height="80"
                             loading="lazy" decoding="async"
                             onclick="jumpToImage(${idx})">
                    `).join('')}
                </div>
            </div>
        `;
    } else {
        imagesHtml = `
            <div class="single-image-container">
                <img src="${product.mainImage}"
                     alt="${product.name}"
                     class="modal-image"
                     width="500" height="400" decoding="async">
            </div>
        `;
    }

    window.currentProductImages = product.type === '2'
        ? product.allVariants
        : (product.images || [product.mainImage]);

    const relatedPacks = !product.isPack
        ? allProducts.filter(p => p.isPack && Array.isArray(p.memberIds) && p.memberIds.includes(product.id))
        : [];

    // ─── SPECS ──────────────────────────────────────────────────────────────
    const specsHtml = product.specs && product.specs.length > 0
        ? `<ul class="product-specs">${product.specs.map(s => `<li>${s}</li>`).join('')}</ul>` : '';

    // ─── CONTENIDO DEL PACK ─────────────────────────────────────────────────
    const packContentsHtml = product.isPack && Array.isArray(product.packItems) && product.packItems.length
        ? `<section class="pack-contents">
             <h3 class="pack-contents-title">Incluye</h3>
             <ul class="pack-contents-list">
               ${product.packItems.map(item => `
                 <li class="pack-contents-item">
                   <img src="${item.mainImage || ''}" alt="" loading="lazy">
                   <span class="pack-contents-name">${item.name}</span>
                   <span class="pack-contents-price">${formatPrice(item.price)}</span>
                 </li>`).join('')}
             </ul>
             ${product.savings > 0 ? `<p class="pack-saving">Ahorras ${formatPrice(product.savings)} comprando el pack</p>` : ''}
           </section>`
        : '';

    // ─── UPSELL: ESTE PRODUCTO ESTÁ EN UN PACK ──────────────────────────────
    const packUpsellHtml = relatedPacks.length
        ? `<section class="pack-upsell">
             <h3 class="pack-upsell-title">También en pack</h3>
             ${relatedPacks.map(pack => `
               <div class="pack-upsell-item">
                 <div class="pack-upsell-info">
                   <strong>${pack.name}</strong>
                   <span class="pack-upsell-items">${(pack.packItems || []).map(i => i.name).join(' · ')}</span>
                   <span class="pack-upsell-price">${formatPrice(pack.price)}${pack.savings > 0 ? ` · ahorras ${formatPrice(pack.savings)}` : ''}</span>
                 </div>
                 <button class="pack-upsell-btn" onclick="addToCart('${pack.id}')">Agregar pack</button>
               </div>`).join('')}
           </section>`
        : '';

    const variableBadge = product.isVariable
        ? `<span class="variable-badge variable-badge-modal">${product.variableName}</span>` : '';

    const templateButtonHtml = product.type === '1'
        ? `<button class="add-to-cart-btn add-to-cart-modal template-btn" onclick="addTemplateOnly('${product.id}')">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                <polyline points="14 2 14 8 20 8"></polyline>
                <line x1="16" y1="13" x2="8" y2="13"></line>
                <line x1="16" y1="17" x2="8" y2="17"></line>
            </svg>
            ${formatPrice(roundTo90(config.tipos['1']?.precioPlantillaDigital ?? 1990))} - Solo Plantilla Digital
           </button>` : '';

    const modalDisplayPrice = product.type === '1' ? roundTo90(product.price) : product.price;

    // ─── SELECTOR DE VARIANTES (TIPO 2) ─────────────────────────────────────
    let variantSelectorHtml = '';
    if (product.type === '2' && product.allVariants && product.allVariants.length > 1) {
        variantSelectorHtml = `
            <div class="image-variant-selector">
                <label>Seleccionar Variante:</label>
                <div class="variant-images">
                    ${product.allVariants.map((img, idx) => {
                        const vp = allProducts.find(p =>
                            p.parentProduct === product.parentProduct && p.images && p.images[0] === img
                        );
                        const vname = vp ? vp.variableName : `Variante ${idx + 1}`;
                        return `<div class="variant-image-container ${product.mainImage === img ? 'selected' : ''}"
                                 onclick="selectImageVariant('${product.parentProduct || product.id}', ${idx})"
                                 title="${vname}">
                                <img src="${img}" alt="${vname}" class="variant-thumbnail">
                                <span class="variant-tooltip">${vname}</span>
                            </div>`;
                    }).join('')}
                </div>
            </div>
        `;
    }

    // ─── SELECTOR CANTIDAD Y PRECIO (TIPO 2) ─────────────────────────────────
    const quantitySelectorHtml = product.type === '2'
        ? `<div class="quantity-selector">
            <label for="productQuantity">Cantidad:</label>
            <div class="quantity-input-wrapper">
                <button class="qty-input-btn" onclick="adjustModalQuantity(-100)">-100</button>
                <button class="qty-input-btn" onclick="adjustModalQuantity(-10)">-10</button>
                <button class="qty-input-btn" onclick="adjustModalQuantity(-1)">-1</button>
                <input type="number" id="productQuantity" value="1" min="1" class="quantity-input"
                       onchange="updateModalPrice()" step="1">
                <button class="qty-input-btn" onclick="adjustModalQuantity(1)">+1</button>
                <button class="qty-input-btn" onclick="adjustModalQuantity(10)">+10</button>
                <button class="qty-input-btn" onclick="adjustModalQuantity(100)">+100</button>
            </div>
            <span class="unit-price">Precio unitario: ${formatPrice(product.price)}</span>
           </div>` : '';

    const priceDisplayHtml = product.isPack
        ? `<div class="modal-price modal-price-pack">
             ${product.regularPrice > product.price ? `<span class="price-old">${formatPrice(product.regularPrice)}</span>` : ''}
             <span>${formatPrice(product.price)}</span>
           </div>`
        : product.type === '2'
            ? `<div class="modal-price modal-price-total">Total: <span id="modalTotalPrice">${formatPrice(product.price)}</span></div>`
            : `<div class="modal-price">${formatPrice(modalDisplayPrice)}</div>`;

    modalBody.innerHTML = `
        ${imagesHtml}
        <div class="modal-details">
            <div class="modal-title-row">
                <h2 class="modal-title">${product.name}</h2>
            </div>
            ${variableBadge}
            <span class="modal-category">${(product.tags || [product.category]).join(' · ')}</span>
            <p class="modal-description">${product.description}</p>
            ${packContentsHtml}
            ${specsHtml}
            ${variantSelectorHtml}
            ${quantitySelectorHtml}
            ${priceDisplayHtml}
            <button class="add-to-cart-btn add-to-cart-modal" onclick="addToCartWithQuantity('${product.id}')">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="9" cy="21" r="1"></circle>
                    <circle cx="20" cy="21" r="1"></circle>
                    <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
                </svg>
                Agregar al Carrito
            </button>
            ${templateButtonHtml}
            ${window.STATIC_MODE && publishedSlugs.has(product.slug)
                ? `<a class="product-permalink" href="${productLink(product)}">Ver ficha completa</a>` : ''}
            ${packUpsellHtml}
        </div>
    `;

    modalBody.querySelector('.modal-title-row').append(favoriteButton(product.id, product.name));
    const family = familyOf(product);
    if (family) {
        const choices = allProducts.filter(p => familyOf(p) === family);
        if (choices.length > 1) {
            const label = document.createElement('strong');
            label.textContent = 'Elige tu variante (' + choices.length + ')';
            modalBody.querySelector('.modal-category').after(label, variantButtons(choices, product));
        }
    }
    const modal = document.getElementById('productModal');
    const switching = modal.classList.contains('show');
    if (!switching) modal.querySelector('.modal-content').scrollTop = 0;
    modal.classList.add('show');
    const chosen = modalBody.querySelector('.kit-options [aria-pressed="true"]');
    if (chosen) chosen.parentElement.scrollTop = Math.max(0, chosen.offsetTop - 60);
    document.body.style.overflow = 'hidden';

    // Actualizar la URL para que sea compartible y funcione con F5
    if (product.slug) {
        history[switching ? 'replaceState' : 'pushState']({ productoSlug: product.slug }, '', '?producto=' + encodeURIComponent(product.slug));
    }
}


// ✅ NUEVO: SELECCIONAR VARIANTE POR IMAGEN (PARA TIPO 2)
function selectImageVariant(parentProductId, imageIndex) {
    // Buscar todas las variantes de este producto padre en allProducts
    const variants = allProducts.filter(p =>
        (p.parentProduct === parentProductId || p.id.startsWith(parentProductId)) && p.type === '2'
    );

    // Si hay variantes en allProducts, buscar la que corresponde a esta imagen
    if (variants.length > 0) {
        const targetImage = window.currentProductImages[imageIndex];
        const selectedVariant = variants.find(v => v.mainImage === targetImage);

        if (selectedVariant) {
            window.currentProduct = selectedVariant;
        }
    }

    // Actualizar imagen en el carrusel
    currentImageIndex = imageIndex;
    updateCarouselImage();

    // Actualizar miniaturas seleccionadas
    document.querySelectorAll('.variant-image-container').forEach((container, idx) => {
        container.classList.toggle('selected', idx === imageIndex);
    });

    // Actualizar precio si es tipo 2
    if (window.currentProduct && window.currentProduct.type === '2') {
        const quantityInput = document.getElementById('productQuantity');
        const quantity = parseInt(quantityInput?.value) || 1;
        const totalPriceEl = document.getElementById('modalTotalPrice');

        // Extraer nombre de la variante del nombre del archivo de imagen
        const targetImage = window.currentProductImages[imageIndex];
        const fileName = targetImage.substring(targetImage.lastIndexOf('/') + 1, targetImage.lastIndexOf('.'));
        let variantName = fileName.replace(/_/g, ' ').replace(/-/g, ' ').trim();
        if (!variantName || variantName === '' || variantName.toLowerCase() === 'image') {
            variantName = `Variante ${imageIndex + 1}`;
        }
        if (imageIndex === 0) variantName = "Standard";

        // Actualizar el nombre de la variante en el producto actual
        window.currentProduct.variableName = variantName;
        window.currentProduct.mainImage = targetImage;

        if (totalPriceEl) {
            totalPriceEl.textContent = formatPrice(window.currentProduct.price * quantity);
        }
    }
}

// ✅ NUEVO: AGREGAR AL CARRITO CON CANTIDAD (PARA TIPO 2)
function addToCartWithQuantity(productId) {
    const product = window.currentProduct || allProducts.find(p => p.id === productId);
    if (!product) return;

    if (product.type === '2') {
        const quantityInput = document.getElementById('productQuantity');
        const quantity = parseInt(quantityInput?.value) || 1;

        // Calcular precio total
        const totalPrice = product.price * quantity;

        // ✅ CORRECCIÓN: Obtener la imagen actual directamente del carrusel
        const currentImage = window.currentProductImages[currentImageIndex];

        // Extraer nombre de la variante de la imagen actual
        const fileName = currentImage ? currentImage.substring(currentImage.lastIndexOf('/') + 1, currentImage.lastIndexOf('.')) : '';
        let variantName = fileName.replace(/_/g, ' ').replace(/-/g, ' ').trim();
        if (!variantName || variantName === '' || variantName.toLowerCase() === 'image') {
            variantName = `Variante ${currentImageIndex + 1}`;
        }
        if (currentImageIndex === 0) {
            variantName = "Standard";
        }

        // ✅ CREAR UN ID ÚNICO BASADO EN:
        // - ID base del producto
        // - Imagen de la variante (NO la cantidad)
        const uniqueId = `${product.id}-${currentImage}`;

        // ✅ Verificar si ya existe esta variante en el carrito
        const existingItem = cart.find(item => item.uniqueId === uniqueId);

        if (existingItem) {
            existingItem.quantity++;
        } else {
            cart.push({
                uniqueId: uniqueId,
                id: product.id,
                name: product.name,
                price: totalPrice,
                image: currentImage,
                category: product.category,
                quantity: 1,
                unitMultiplier: quantity,
                basePrice: product.price,
                displayQuantity: quantity,
                variantName: variantName,
                variantImage: currentImage,
                type: '2'
            });
        }

        saveCart();
        updateCartUI();
        showCartNotification(`${product.name} (${variantName}) x${quantity}`);
        closeModal();
    } else {
        // Para otros tipos, comportamiento normal
        addToCart(product.id);
        closeModal();
    }
}

// ✅ NUEVO: AJUSTAR CANTIDAD EN MÚLTIPLOS DE 100, 10, 1 (PARA TIPO 2)
function adjustModalQuantity(change) {
    const product = window.currentProduct;
    if (!product || product.type !== '2') return;

    const quantityInput = document.getElementById('productQuantity');
    const totalPriceEl = document.getElementById('modalTotalPrice');

    if (!quantityInput) return;

    let currentValue = parseInt(quantityInput.value) || 1;
    currentValue = Math.max(1, currentValue + change);
    quantityInput.value = currentValue;

    // Actualizar precio total
    if (totalPriceEl) {
        const totalPrice = product.price * currentValue;
        totalPriceEl.textContent = formatPrice(totalPrice);
    }
}

// ✅ NUEVO: ACTUALIZAR PRECIO EN MODAL (PARA TIPO 2)
function updateModalPrice() {
    const product = window.currentProduct;
    if (!product || product.type !== '2') return;

    const quantityInput = document.getElementById('productQuantity');
    const totalPriceEl = document.getElementById('modalTotalPrice');

    if (!quantityInput) return;

    let currentValue = parseInt(quantityInput.value) || 1;
    currentValue = Math.max(1, currentValue);

    // Actualizar precio total
    if (totalPriceEl) {
        const totalPrice = product.price * currentValue;
        totalPriceEl.textContent = formatPrice(totalPrice);
    }
}

// ✅ FUNCIONES DEL CARRUSEL
function navigateCarousel(direction) {
    const totalImages = window.currentProductImages.length;
    currentImageIndex = (currentImageIndex + direction + totalImages) % totalImages;
    updateCarouselImage();
}

function jumpToImage(index) {
    currentImageIndex = index;
    updateCarouselImage();
}

function updateCarouselImage() {
    const mainImage = document.getElementById('carouselMainImage');
    const type2Image = document.getElementById('type2MainImage');
    const counter = document.getElementById('currentImageNum');
    const thumbnails = document.querySelectorAll('.carousel-thumbnail');
    
    const newSrc = window.currentProductImages ? window.currentProductImages[currentImageIndex] : null;

    if (mainImage && newSrc) {
        mainImage.src = newSrc;
        if (counter) counter.textContent = currentImageIndex + 1;
        thumbnails.forEach((thumb, idx) => {
            thumb.classList.toggle('active', idx === currentImageIndex);
        });
    }

    // Para tipo 2: actualizar la imagen principal única
    if (type2Image && newSrc) {
        type2Image.src = newSrc;
    }

    // Actualizar selector de variantes si es tipo 2
    if (window.currentProduct && window.currentProduct.type === '2') {
        document.querySelectorAll('.variant-image-container').forEach((container, idx) => {
            container.classList.toggle('selected', idx === currentImageIndex);
        });
        const parentProductId = window.currentProduct.parentProduct || window.currentProduct.id;
        selectImageVariant(parentProductId, currentImageIndex);
    }
}

function closeModal() {
    document.getElementById('productModal').classList.remove('show');
    document.body.style.overflow = 'auto';
    currentImageIndex = 0;
    // Restaurar la URL limpia al cerrar el modal
    history.pushState(null, '', window.location.pathname);
}

// Soporte para teclas de navegación
document.addEventListener('keydown', function(e) {
    const modal = document.getElementById('productModal');
    if (modal.classList.contains('show')) {
        if (e.key === 'ArrowLeft') {
            navigateCarousel(-1);
        } else if (e.key === 'ArrowRight') {
            navigateCarousel(1);
        } else if (e.key === 'Escape') {
            closeModal();
        }
    }
});

document.addEventListener('DOMContentLoaded', async function() {
    loadFavorites();
    loadCart();
    const panel = document.getElementById('extraFilters');
    const toggle = document.getElementById('toggleFilters');
    function setPanel(open) {
        panel.hidden = !open;
        toggle.setAttribute('aria-expanded', String(open));
    }
    function applyFilters() {
        filterProducts();
        const top = toggle.closest('.toolbar').getBoundingClientRect().top;
        const grid = document.getElementById('productsGrid');
        if (grid.getBoundingClientRect().top < top) {
            document.getElementById('catalogo').scrollIntoView({block: 'start'});
        }
    }
    toggle.onclick = () => setPanel(panel.hidden);
    document.getElementById('favoritesOnly').onclick = () => {
        onlyFavorites = !onlyFavorites;
        setPanel(false);
        applyFilters();
    };
    for (const id of ['budget', 'difficulty', 'priceOrder']) {
        document.getElementById(id).onchange = applyFilters;
    }
    document.getElementById('resetFilters').onclick = () => {
        for (const id of ['budget', 'difficulty', 'priceOrder', 'searchInput']) {
            document.getElementById(id).value = '';
        }
        document.getElementById('categoryFilter').value = 'all';
        onlyFavorites = false;
        setPanel(false);
        applyFilters();
    };
    await loadConfig();
    await loadProducts();
    document.getElementById('searchInput').addEventListener('input', applyFilters);
    document.getElementById('categoryFilter').addEventListener('change', applyFilters);
    document.querySelector('.close-modal').addEventListener('click', closeModal);
    window.addEventListener('click', (e) => { if (e.target.id === 'productModal') closeModal(); });

    // Botón atrás del navegador: cerrar modal si está abierto
    window.addEventListener('popstate', function(e) {
        const modal = document.getElementById('productModal');
        if (modal.classList.contains('show')) {
            modal.classList.remove('show');
            document.body.style.overflow = 'auto';
            currentImageIndex = 0;
        }
    });
});

// ✅ CARGAR CONFIGURACIÓN DESDE EL SERVIDOR O ARCHIVO ESTÁTICO
async function loadConfig() {
    // ✅ MODO ESTÁTICO: usar config.json si window.STATIC_MODE está activo
    const endpoint = window.STATIC_MODE ? './config.json' : '/api/config';
    try {
        const response = await fetch(endpoint);
        if (!response.ok) throw new Error('Error al cargar configuración');
        config = await response.json();
        console.log('✅ Configuración cargada:', config);
    } catch (error) {
        console.warn('Warning: No se pudo cargar config.json, usando valores por defecto');
    }
}
