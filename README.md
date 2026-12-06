# Mis Compras

![Mis Compras](public/iconos/icono-192.png)

Aplicación para planificar las compras personales: **productos**, **comercios** y **listas de la compra**.

Hecha con la misma plataforma que Cuentas Claras: **Angular 21**, aplicación web instalable (**PWA**) que
funciona en el ordenador (navegador, o instalada desde Chrome/Edge) y en el móvil (Android e iPhone).

El logo y los iconos (favicon, PWA, iPhone) se generan con `node scripts/generar-iconos.mjs` a partir del
símbolo definido en ese script.

## Requisitos

- Node.js 24 (probado con 24.13.0) y npm.

## Comandos de desarrollo

```bash
npm install      # instalar dependencias (la primera vez)
npm start        # desarrollo en el navegador (http://localhost:4202), con recarga en caliente
npm run build    # compila la versión de producción en dist/Compras/browser
```

Usa el puerto 4202 para poder tener abierta a la vez Cuentas Claras (4200/4201).

## Instalarla en este ordenador

```bash
npm run local    # compila la versión de producción y la sirve en http://localhost:4300
```

Abre http://localhost:4300 en Chrome o Edge y pulsa el icono **Instalar** de la barra de direcciones (o
⋮ → Enviar, guardar y compartir → Instalar página como aplicación). Queda con su icono en el menú Inicio y
abre en su propia ventana.

- Una vez instalada abre **aunque el servidor no esté en marcha** (el service worker la guarda). Hace falta
  `npm run local` solo para instalarla y para que reciba los cambios nuevos: al abrirla aparece entonces
  «Hay una versión nueva — Actualizar».
- Los datos van ligados a la dirección `http://localhost:4300`: no cambies el puerto. Son otros que los de
  `npm start` (4202); para pasarlos de uno a otro, Exportar copia e Importar copia.
- El servidor (`scripts/servir.mjs`) no necesita dependencias y solo atiende a este ordenador.

## Dónde se guardan los datos

Sin cuenta, **en el navegador** (almacenamiento local, clave `compras.datos`): no hace falta usuario,
pero los datos son de ese navegador y ese dispositivo. Si se abre en dos pestañas, los cambios de una
aparecen en la otra.

Con una cuenta de Google, los datos se guardan además en **Firestore** (la base de datos de Firebase),
en un único documento por persona: `usuarios/{uid}/datos/app`. Así se ven en todos los dispositivos
donde se entre con esa misma cuenta. La cuenta es **opcional**: la aplicación sigue funcionando sin
ella. Una cuenta = un conjunto de datos; no se comparten datos entre personas.

- La primera vez que se entra con Google, si la cuenta aún no tiene datos, los datos que hubiera en
  ese navegador se **mueven** a la cuenta. Si la cuenta ya tiene datos, mandan los de la cuenta y los
  locales se quedan como estaban. Los datos locales se asocian a la primera cuenta que entra en ese
  navegador: otra cuenta no los hereda.
- Al cerrar sesión se vuelve al modo local de ese navegador. Si los datos se habían movido a la
  cuenta, el modo local aparece vacío; los datos siguen guardados en la cuenta.
- Cada cuenta tiene su propia copia local (`compras.datos.{uid}`), para que al abrir la aplicación sin
  conexión se vean sus datos y no se mezclen con los de otra cuenta.
- Los cambios se guardan con un pequeño retardo (700 ms) para agruparlos. El estado se ve en el pie
  del menú: «Sincronizado», «Guardando…», «Sin conexión…».
- Sin conexión se puede seguir usando: los cambios se guardan en la copia local y Firestore los envía
  al reconectar. Si se edita lo mismo en dos dispositivos sin conexión, gana la última escritura.
- **Exportar copia** e **Importar copia** (al pie del menú) siguen disponibles en los dos modos y
  guardan/recuperan todos los datos en un archivo JSON. Son la copia de seguridad recomendada.

Todo el acceso al almacenamiento local pasa por `src/app/core/almacen.ts`; la sincronización con
Firestore está en `src/app/core/datos.store.ts`.

## Cuenta y sincronización (Firebase)

La aplicación usa **Firebase Authentication** (solo Google) y **Firestore** en el plan gratuito
**Spark**. No hay servidor propio ni funciones en la nube: el navegador habla directamente con Firebase
y las reglas de `firestore.rules` impiden que nadie acceda a los datos de otra persona.

### 1. Crear el proyecto

1. Entra en <https://console.firebase.google.com> y crea un proyecto (por ejemplo, `mis-compras`).
2. Dentro del proyecto, añade una aplicación web (icono `</>`), con el nombre que quieras.
3. Copia los datos de «Configuración del SDK» en `src/environments/environment.ts`:

   ```ts
   export const environment = {
     production: false,
     firebase: {
       apiKey: '...',
       authDomain: '...firebaseapp.com',
       projectId: '...',
       storageBucket: '....appspot.com',
       messagingSenderId: '...',
       appId: '...',
     },
   };
   ```

   Si se dejan vacíos, la aplicación funciona solo en modo local y no muestra el botón de Google.
   Estos datos son públicos (no son secretos); lo que protege los datos son las reglas de Firestore.

### 2. Activar Google y Firestore

1. **Authentication → Sign-in method → Google**: actívalo y elige un correo de asistencia.
2. **Firestore Database → Crear base de datos**: elige una región europea (por ejemplo,
   `europe-west1` o `europe-west3`). La región no se puede cambiar después.
3. Aplica las reglas de `firestore.rules`. Se puede hacer desde la consola (Firestore → Reglas) o con
   Firebase CLI:

   ```bash
   npx firebase-tools login
   npx firebase-tools use --add
   npx firebase-tools deploy --only firestore:rules
   ```

   Las reglas permiten a cada usuario leer y escribir solo `usuarios/{su-uid}/datos/app`; el resto
   queda cerrado.

### 3. Dominios autorizados y pantalla de consentimiento

1. **Authentication → Settings → Authorized domains**: añade el dominio donde se publica la
   aplicación (por ejemplo, `mi-app.vercel.app`). `localhost` ya está permitido para desarrollo.
2. En **Google Cloud Console → APIs & Services → OAuth consent screen**, publica la pantalla de
   consentimiento en producción. Si se queda en «Testing», la sesión de Google puede caducar a los
   7 días. Mientras esté en pruebas, añade tu correo en «Test users».

### 4. Publicar

La aplicación se publica como siempre (Vercel, `vercel.json`). No hace falta configurar variables de
entorno: la configuración de Firebase va en `src/environments/environment.ts`. Después de publicar,
añade el dominio nuevo a los dominios autorizados de Firebase.

### Límites del plan gratuito

El plan Spark incluye, entre otros límites, 1 GiB de almacenamiento en Firestore, unas 50 000
lecturas y 20 000 escrituras al día, y 10 GiB de salida al mes. Para 10–20 personas que abren la
aplicación de vez en cuando es más que suficiente: cada usuario ocupa un documento y cada cambio
agrupado es una escritura. Un documento de Firestore no puede pasar de 1 MiB; si algún día los datos
crecen mucho, conviene exportar una copia y archivar listas antiguas. El plan Spark no incluye copias
de seguridad automáticas ni Cloud Functions.


## Funcionamiento

Se trabaja en este orden (y así aparece en el menú): **Comercios → sus Productos → Listas de la compra**.

- **Comercios**: el primer paso. Al crear uno se entra en él. Su pantalla muestra sus productos y es donde
  se **crean los productos** («Nuevo producto»). Al borrar un comercio se borran también sus productos,
  que se quitan de las listas (se avisa antes).
- **Productos**: cada ficha es un producto tal como se compra en su comercio (uno solo, obligatorio):
  nombre, precio (obligatorio), cantidad (unidades que trae), peso (kg o g; por defecto kg), volumen (l, cl o
  ml; por defecto l), categoría, subcategoría y descuentos. Cantidad, peso y volumen son opcionales,
  pero hace falta al menos uno (es con lo que se calcula el precio por unidad, kilo o litro). El mismo artículo en otro formato es otra
  ficha: «Croquetas, 1 unidad, 0,20 €» y «Croquetas, 8 unidades, 2,40 €».
  - **Categoría** y **subcategoría** (opcionales; la subcategoría, de la categoría elegida). Su lista es
    un panel flotante propio (no el desplegable del sistema): no mueve la página, se abre hacia abajo o hacia
    arriba según el sitio (en espejo: la fila en blanco, «sin categoría», siempre junto al campo) y se desplaza
    dentro. La última opción, en verde, es «Nueva categoría…» / «Nueva subcategoría…»: abre en el mismo panel un
    campo para el nombre, con cancelar (✕, o Esc) y, a su derecha, aceptar (✓, o Intro). Sin categoría, la subcategoría queda en gris
    y no se abre. Al aceptar, si ya existe con ese nombre (sin
    distinguir mayúsculas ni tildes) la elige; si no, la crea y la deja elegida.
  - **Descuentos** (sección plegada por defecto, entre separadores; su cabecera muestra siempre «Descuento:
    ahorro · Precio: precio final»). Se pueden combinar y cada uno tiene su casilla para activarlo o
    desactivarlo sin perder el valor: «Descuento del xx %», «Segunda unidad al xx %» (trae 50) y «Precio de N
    por M unidades» (trae 3 por 2: te llevas 3 y pagas 2). Escribir un valor marca la casilla y vaciarlo la
    desmarca. Con «2ª unidad» o «N por M», la cantidad pasa a ser la que exige el descuento (2 o N; si están los
    dos, la del lote) y el precio es el de una unidad. El precio final se calcula aplicando primero el lote,
    luego la 2ª unidad (por parejas, sobre las que sobran) y al final el porcentaje. En todos los listados se ve
    el precio final (el de antes tachado y las etiquetas «−10 %», «2ª al 50 %», «3 por 2»); los precios por
    unidad, kilo o litro, la ordenación y los importes de las listas lo usan. Los «Precio de X € por N unidades»
    del formato anterior se convierten en «X por N».
  - **Vigencia de los descuentos**: dentro de la sección de descuentos, **Incorporación** y **Caducidad**
    (opcionales: al guardar, sin incorporación se toma la fecha de hoy; sin caducidad no caduca; si hay
    caducidad, debe ser posterior a la incorporación). El descuento
    solo se aplica a las compras hechas entre las dos fechas, ambas incluidas; fuera de ellas el producto
    cuesta lo de sin descuento. En una lista de la compra cuenta su fecha (importes, totales, precios por
    unidad, kilo o litro y orden al elegir productos); en el catálogo, hoy. Fuera de fecha, las etiquetas del
    descuento se ven en gris y el precio no se tacha.
  - El formulario va en líneas: nombre; precio (y el comercio, al editar); cantidad, peso y volumen;
    categoría y subcategoría; descuentos (con sus fechas).
    El peso y el volumen son un solo campo con su unidad dentro. Los campos numéricos no llevan flechas.
  - Con el precio se calculan los **precios de referencia** para comparar, debajo de su campo: por unidad
    (si trae varias), por kilo y por litro (con el descuento aplicado).
  - En las tablas de productos, la columna **Descuento** marca su vigencia hoy: «Desde dd/mm/aaaa» si aún
    no ha empezado, «Caducado», «En N días» si caduca en los próximos 7 días, «Hasta dd/mm/aaaa» o «Vigente».
  - La pantalla **Productos** es el catálogo de todos; tiene «Nuevo producto» (con el comercio del filtro
    propuesto, que se puede cambiar o crear con «Nuevo comercio…»): se filtra por nombre (sin distinguir mayúsculas ni
    tildes), comercio, categoría o subcategoría y descuento (vigente hoy, caduca pronto, aún no vigente,
    caducado o sin descuento), y desde ahí se editan (también se pueden pasar a otro comercio), se borran
    o se **duplican**: la copia lleva todos los datos y se puede guardar en otro comercio (para el mismo
    producto en varios comercios). No crea productos: eso se hace en su comercio.
  - Al borrar un producto se quita de las listas en que aparece.
  - Datos de versiones anteriores: los productos sin comercio pasan a uno llamado «Sin comercio»; los que
    no tenían precio quedan a 0 € (al editarlos se pide); la unidad (presentación) y las notas se descartan.
- **Categorías** (menú lateral): cada una con un nombre y sus subcategorías. Se crean, renombran (pulsando el
  nombre) y borran ahí. Al borrar una categoría sus productos quedan sin categoría; al borrar una subcategoría,
  se quedan solo con la categoría. Pulsar el número de productos abre el catálogo filtrado.
- **Listas de la compra**: nombre, fecha prevista y notas. Se les asignan productos:
  - **Filtro por comercio** (a la derecha de los totales): la tabla y los totales muestran solo lo de ese
    comercio, y el buscador, «Elegir productos» y «Nuevo producto» lo asumen por defecto.
  - **Nuevo producto** (o, en el buscador, «Crear el producto «…»» cuando lo escrito no existe): crea el
    producto y lo añade a la lista. Como no se está en un comercio, se elige en la ficha (con «Nuevo comercio…»
    para crearlo al momento).
  - Escribiendo su nombre (↑ ↓ e Intro con el teclado); añadir uno que ya está suma una unidad.
  - Con **Elegir productos**: se elige una categoría y una subcategoría (con su número de productos; también
    «Sin categoría» y «Sin subcategoría») y aparecen sus productos que **aún no están en la lista**, que se
    pueden filtrar por nombre y **ordenar** por nombre, precio por unidad, por kilo o por litro (de menor a
    mayor; al lado del precio se ve el de referencia y los que no tienen esa medida van al final). Al pulsar
    un producto se añade a la lista y se cierra la ventana. Abajo: «De N producto(s) M seleccionados» (los de
    esa subcategoría que ya están en la lista). Al volver a abrirla empieza por la última categoría y orden.
  - En la lista se ven en una tabla, con su **comercio** como columna, las unidades a comprar (− / +), el importe y la casilla
    de **comprado**, una columna **Cantidad** (las unidades que trae cada producto) y otra **Descuento** (lo que se ahorra en la
    línea y su porcentaje). En **Importe**, arriba el importe con descuento y debajo, tachado, el de sin
    descuento; al pasar el ratón (o mantener pulsado en una pantalla táctil) un tooltip muestra el precio por
    unidad, kilo y litro. En el móvil (sin
    encabezado de columnas) cada producto va en dos líneas: el nombre con «comercio · cantidad · medidas» debajo
    y el importe con el de antes tachado y el % de descuento; debajo, las unidades (− / +) y las acciones; los comprados pasan al final, tachados. El lápiz de cada fila modifica la ficha del producto.
  - Totales: estimado, comprado y lo que falta.
  - **Hecha** la cierra (queda en el historial, de solo lectura) y **Reabrir** la vuelve a abrir.
    **Repetir** crea una lista nueva con los mismos productos y unidades.
  - La pantalla de listas filtra por estado (pendientes, hechas, todas), por periodo (esta semana, este mes,
    mes anterior, este año, de hoy en adelante) y por producto (las listas que lo contienen).
- **Menú lateral**: Listas de la compra, Comercios, Productos y Categorías; debajo, separadas por
  líneas, las listas pendientes (con lo comprado de cada una) y los comercios (con su número de productos),
  que abren cada una. Al pie están la **cuenta** (opcional) y **Exportar/Importar copia**: con una
  cuenta se ve el nombre, el estado de sincronización y «Cerrar sesión»; sin cuenta, «Continuar con
  Google».
- **Ventanas** (producto, comercio, lista, renombrar categoría): no tienen pie; en la cabecera, junto al
  título, van cancelar (✕) y guardar (✓, el más a la derecha; Intro también guarda). Cancelar (✕ o Esc) con
  datos cambiados muestra un recuadro flotante bajo el ✕, «¿Descartar los cambios?», con «Seguir editando»
  y «Descartar»; sin cambios, cierra directamente. «Elegir productos» solo tiene el ✕ (cerrar).
- Los importes se guardan en céntimos (enteros) para evitar errores de redondeo.

## Estructura

```
src/app/core/        modelos, utilidades (formato, precios de referencia, validación), almacén,
                     autenticación (Google) y estado/sincronización (DatosStore)
src/app/shared/      modal, confirmaciones/avisos, iconos, logo, menú lateral, preferencias, versión nueva (PWA)
src/app/pages/       comercios (lista y detalle con sus productos), productos (catálogo, ficha y filas)
                     categorías y listas (lista, detalle, buscador y selector de productos)
src/environments/    configuración de Firebase (pública)
firestore.rules     reglas de seguridad: cada usuario solo accede a sus datos
src/styles.scss      estilos generales (los mismos de Cuentas Claras)
src/pantallas.scss   estilos de las pantallas
```
