# PayPal para PixChile

El modo inicial es Sandbox. La rama paypal-sandbox admite ambos modos. La configuración de Cloudflare determina cuál está activo.

## Cobros reales

Usa la aplicación Live de la cuenta Business que recibe los pagos. En Cloudflare Pages, en Production de figuras, añade PAYPAL_LIVE_ID como texto y PAYPAL_LIVE_SECRET como secreto cifrado. Conserva PIX_INDEX_READ, revisa su vencimiento y renueva el token antes de que caduque. No agregues estas credenciales a Preview ni al repositorio.

Para habilitar los cobros, configura PAYPAL_MODE como texto con el valor exacto live y vuelve a desplegar la última versión. Solo se aceptan pagos Live en https://figuras-6it.pages.dev. Al cambiar de dominio actualiza la lista de orígenes permitidos y las pruebas. La tienda cobra US$2 por unidad de plantilla. Los productos físicos y pedidos mixtos siguen por WhatsApp. Las pestañas antiguas deben recargarse.

Antes de cobrar, el servidor busca las guías privadas. Una vez confirmada la captura, el comprador recibe enlaces en pantalla y puede guardarlos como texto. Los enlaces son privados y transferibles. No se envían correos. Si el pago figura pendiente, consultar PayPal y recuperar las guías cuando se complete, sin repetir la compra. La recuperación depende de la cookie de 24 horas, el índice y el catálogo vigentes. Fuera de ese plazo verifica manualmente el pago en PayPal antes de reenviar enlaces. No hay webhooks ni registro de pedidos propio.

Para volver a pruebas usa PAYPAL_MODE=sandbox y vuelve a desplegar. Esto también cambia el entorno de recuperación. Las variables de Sandbox y PIX_TEST_BUYER no autorizan entregas Live.

# Prueba de PayPal en Cloudflare Pages

En Sandbox se simulan las compras. No hay cobros reales. La entrega se muestra en pantalla. El precio fijo por plantilla es US$2. Los precios del catálogo y los pedidos por WhatsApp siguen en CLP.

1. En PayPal Developer, crea una aplicación Sandbox de vendedor. Usa una cuenta personal Sandbox distinta para comprar.
2. Conecta pixchile/figuras a un proyecto de Cloudflare Pages. Usa la rama paypal-sandbox, raíz del repo, comando `node paypal/build.mjs`, salida `dist` y Node 22 o superior. El sitio usa el contenido exportado de docs y las funciones de functions/api.
3. En la configuración del entorno que probarás, añade PAYPAL_SANDBOX_ID (Client ID) y PAYPAL_SANDBOX_SECRET (Secret, cifrado). No subas las claves a GitHub. Vuelve a desplegar.
4. En la URL de Pages agrega dos plantillas y verifica US$4. Cancela y revisa que sigan en el carrito. Repite y aprueba con el comprador de prueba. Comprueba el detalle y la captura en la cuenta de vendedor Sandbox. Un kit físico o un carrito mixto debe ofrecer solo WhatsApp.

Pruebas locales con servicios simulados, desde la raíz del proyecto

```sh
node --test paypal/test.mjs paypal/client.test.mjs
```


## Entrega de prueba

Por defecto se muestran imágenes públicas de los modelos comprados. Para probar enlaces privados configura únicamente en Production del proyecto de pruebas, con la rama paypal-sandbox controlada por ti, y vuelve a desplegar.

- PIX_TEST_BUYER (Secret) contiene el correo personal de Sandbox autorizado, terminado en @personal.example.com. Se compara con el correo que PayPal devuelve para la orden.
- PIX_INDEX_READ (Secret) contiene un token de GitHub de tipo fine-grained, temporal, limitado a pixchile/pix-guias-fuente con Contents de solo lectura. Este permiso permite leer el repositorio entero aunque el código solo solicita indice.json. No lo guardes en el repositorio ni en Preview. Si continúas en Live, mantén un token válido y revoca los antiguos.

Haz una compra nueva con la cuenta autorizada. Guarda los enlaces en texto y verifica que cada guía coincida. No compartas el archivo, quien posea un enlace podrá abrirlo. Una cuenta distinta solo debe recibir vistas previas. No se envían correos.

Usa Recuperar guías de prueba en el carrito desde el mismo navegador durante las 24 horas siguientes. Se consulta el último pedido guardado en la pestaña o la última cookie de pedido disponible. La consulta solo lee pedidos terminados y nunca inicia cobros. Depende de que siga disponible el catálogo, la guía y la orden. Si falta el índice privado, se conserva el comprobante y se puede volver a consultar el pedido. Una captura ya completada no se vuelve a cobrar. Los pedidos anteriores a la incorporación de la cookie de compra no se pueden recuperar por esta vía.
