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

De momento, **en el navegador** (almacenamiento local, clave `compras.datos`): no hace falta usuario,
pero los datos son de ese navegador y ese dispositivo. Si se abre en dos pestañas, los cambios de una
aparecen en la otra. **Exportar copia** e **Importar copia** (al pie del menú) guardan y recuperan todos
los datos en un archivo JSON.

Todo el acceso a los datos pasa por `src/app/core/almacen.ts` (interfaz `Almacen`). Para usar la aplicación
en varios dispositivos se añadirá un almacén en la nube (Firebase: Authentication y Firestore, como Cuentas
Claras) y una pantalla de acceso, sin cambiar el resto de la aplicación.

## Funcionamiento

Se trabaja en este orden (y así aparece en el menú): **Comercios → sus Productos → Listas de la compra**.

- **Comercios**: el primer paso. Al crear uno se entra en él. Su pantalla muestra sus productos y es donde
  se **crean los productos** («Nuevo producto»). Al borrar un comercio se borran también sus productos,
  que se quitan de las listas (se avisa antes).
- **Productos**: cada ficha es un producto tal como se compra en su comercio (uno solo, obligatorio):
  nombre, precio (obligatorio), cantidad (unidades que trae), peso (kg o g; por defecto kg), volumen (l, cl o
  ml; por defecto l), fecha de incorporación y fecha de caducidad. Cantidad, peso y volumen son opcionales,
  pero hace falta al menos uno (es con lo que se calcula el precio por unidad, kilo o litro). El mismo artículo en otro formato es otra
  ficha: «Croquetas, 1 unidad, 0,20 €» y «Croquetas, 8 unidades, 2,40 €».
  - **Categoría** y **subcategoría** (opcionales; la subcategoría, de la categoría elegida). Cada una tiene un
    botón «+» para crear una nueva ahí mismo (Intro la crea y la deja elegida; si ya existe con ese nombre, la elige).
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
  - El formulario va en líneas: nombre; precio (y el comercio, al editar); cantidad, peso y volumen;
    categoría y subcategoría; fechas.
    El peso y el volumen son un solo campo con su unidad dentro. Los campos numéricos no llevan flechas.
  - Con el precio se calculan los **precios de referencia** para comparar, debajo de su campo: por unidad
    (si trae varias), por kilo y por litro.
  - La **caducidad** se marca: «Caducado» y «En N días» si caduca en los próximos 7 días.
  - La pantalla **Productos** es el catálogo de todos; tiene «Nuevo producto» (con el comercio del filtro
    propuesto, que se puede cambiar o crear con «+»): se filtra por nombre (sin distinguir mayúsculas ni
    tildes), comercio, categoría o subcategoría y caducidad, y desde ahí se editan (también se pueden pasar a otro comercio), se borran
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
    producto y lo añade a la lista. Como no se está en un comercio, se elige en la ficha (con «+» para crear
    el comercio al momento).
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
  que abren cada una.
- Los importes se guardan en céntimos (enteros) para evitar errores de redondeo.

## Estructura

```
src/app/core/        modelos, utilidades (formato, precios de referencia, validación), almacén y estado (DatosStore)
src/app/shared/      modal, confirmaciones/avisos, iconos, logo, menú lateral, preferencias, versión nueva (PWA)
src/app/pages/       comercios (lista y detalle con sus productos), productos (catálogo, ficha y filas)
                     categorías y listas (lista, detalle, buscador y selector de productos)
src/styles.scss      estilos generales (los mismos de Cuentas Claras)
src/pantallas.scss   estilos de las pantallas
```
