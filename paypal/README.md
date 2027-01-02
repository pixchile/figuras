# Prueba de PayPal en Cloudflare Pages

La rama solo usa Sandbox. No hay cobros reales ni despacho de archivos. El precio fijo por plantilla es US$2. Los precios del catálogo y los pedidos por WhatsApp siguen en CLP.

1. En PayPal Developer, crea una aplicación Sandbox de vendedor. Usa una cuenta personal Sandbox distinta para comprar.
2. Conecta pixchile/figuras a un proyecto de Cloudflare Pages. Usa la rama paypal-sandbox, raíz del repo, comando `node paypal/build.mjs`, salida `dist` y Node 22 o superior. El sitio usa el contenido exportado de docs y las funciones de functions/api.
3. En la configuración del entorno que probarás, añade PAYPAL_SANDBOX_ID (Client ID) y PAYPAL_SANDBOX_SECRET (Secret, cifrado). No subas las claves a GitHub. Vuelve a desplegar.
4. En la URL de Pages agrega dos plantillas y verifica US$4. Cancela y revisa que sigan en el carrito. Repite y aprueba con el comprador de prueba. Comprueba el detalle y la captura en la cuenta de vendedor Sandbox. Un kit físico o un carrito mixto debe ofrecer solo WhatsApp.

Pruebas locales con servicios simulados, desde la raíz del proyecto

```sh
node --test paypal/test.mjs paypal/client.test.mjs
```

Antes de vender, valida el flujo real en Sandbox, define cómo entregar las plantillas y gestionar pagos pendientes, revisa enlaces canónicos y mueve el alojamiento comercial fuera de GitHub Pages. Esta versión no admite claves de producción.