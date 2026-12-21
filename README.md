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
  que se quitan de las listas (se avisa antes). No se puede borrar si tiene productos ya comprados
  (pagados) en alguna lista, mientras exista esa lista.
- **Productos**: cada ficha es un producto tal como se compra en su comercio (uno solo, obligatorio):
  nombre, precio, cantidad (unidades que trae), peso (Kg o Gr), volumen (Lt o mL), categoría y
  subcategoría. La **fecha de incorporación** se pone sola al crearlo (no se edita). Los descuentos no son
  del producto sino de cada compra (ver «Listas de la compra»). El mismo artículo en otro formato es otra
  ficha: «Croquetas, 1 unidad, 0,20 €» y «Croquetas, 8 unidades, 2,40 €».
  - **Precio**: hay cuatro formas de definirlo (se guarda la forma con el producto; los de antes, por precio):
    - **Por precio** (la normal): el campo «Precio» (en €) es el del producto y se escribe directamente.
      Debajo, tres pares opcionales con la medida y su precio: «Unidades» y «€/Unidad»; «Peso» y «€/Kg»;
      «Volumen» y «€/Lt» (el precio por peso es siempre por kilo y el de volumen, por litro). El peso y el
      volumen llevan su unidad dentro del campo (Kg ↔ Gr, Lt ↔ mL); al pulsarla la cifra se convierte
      (2,5 Kg → 2500 Gr) y no cambia nada más. Al cambiar el precio se ajustan los pares: Unidades → se
      recalcula el €/Unidad (o, sin unidades, las unidades); Peso y Volumen → se recalcula la medida a partir
      del €/Kg o €/Lt (o, sin él, el €/Kg o €/Lt). Un par vacío no cambia. Con precio, escribir una cifra de un
      par calcula la otra (las unidades se redondean a entero).
    - **Por unidad**, **por peso** o **por volumen**: se eligen con la **etiqueta** al final de la línea de
      «Unidades», «Peso» o «Volumen» (tocarla otra vez vuelve a «por precio»). El campo pasa a ser
      «Precio/Unidad», «Precio/Kilogramo» o «Precio/Litro» (si la línea tenía su precio por unidad de medida,
      ese pasa a ser el precio); solo se ve esa línea, fija (como texto, sin foco), con 1 ud, 1 Kg o 1 Lt, y no se
      guardan más medidas. Al tocar la etiqueta el foco pasa al precio. Al cambiar la unidad (Kg/Gr, Lt/mL)
      el foco sigue en el campo de la medida. En los listados el precio lleva «/Ud», «/Kg» o «/Lt».
    - Un producto nuevo empieza por precio y con 1 unidad. Se guardan el precio, la forma y las medidas (los
      precios por unidad de medida se recalculan al abrir la ficha). Los cl de antes pasan a mL.
  - **Categoría/Subcategoría** (opcionales): un solo campo a todo el ancho («Lácteos / Yogur»). Su lista es
    un panel flotante propio (no el desplegable del sistema) que no mueve la página y se desplaza dentro:
    - Primero una fila en blanco («sin categoría»); después las categorías, cada una con un botón al final
      (v) que despliega o contrae sus subcategorías, debajo y con sangría. Al abrir el listado solo se ve
      desplegada la categoría de la subcategoría elegida (si la hay); las demás, contraídas.
    - Se puede elegir solo la categoría o una subcategoría (que elige también su categoría).
    - La última subcategoría de cada grupo lleva «+» para crear otra en esa categoría; si no tiene ninguna,
      hay una fila en blanco con el «+». Al final, en verde, «Nueva categoría…».
    - Para crear, el mismo panel pide el nombre, con cancelar (✕, o Esc) y aceptar (✓, o Intro). Si ya existe
      con ese nombre (sin distinguir mayúsculas ni tildes) la elige; si no, la crea y la deja elegida.
  - El formulario va en líneas: nombre; precio (y el comercio, al editar); las tres líneas del precio
    (unidad, peso y volumen); categoría/subcategoría. Los campos numéricos no llevan flechas.
  - Con el precio se calculan los **precios de referencia** para comparar productos: por unidad, por kilo
    y por litro.
  - En las tablas de productos, la columna **Incorporación** muestra la fecha de alta de cada producto.
  - La pantalla **Productos** es el catálogo de todos; tiene «Nuevo producto» (con el comercio del filtro
    propuesto, que se puede cambiar o crear con «Nuevo comercio…»): se filtra por nombre (sin distinguir mayúsculas ni
    tildes), comercio y categoría o subcategoría, y desde ahí se editan (también se pueden pasar a otro comercio), se borran
    o se **duplican**: la copia lleva todos los datos y se puede guardar en otro comercio (para el mismo
    producto en varios comercios). No crea productos: eso se hace en su comercio.
    - Filtros: el **buscador** es el de la lista de la compra (lo escrito filtra la tabla y propone productos;
      elegir uno abre su ficha y «Crear el producto «…»» abre una nueva con ese nombre) y, en una misma línea, el
      **comercio** (sin la «v», para dejar sitio al nombre) y la **categoría/subcategoría** (el selector de «Elegir productos», con «Todas las categorías»
      y «Sin categoría»); los nombres largos se cortan con «…». La categoría va en la dirección (`?categoria=`).
  - Acciones de cada producto (en su comercio y en el catálogo): en escritorio, los botones de la fila; en el
    móvil, se toca la fila y sale un menú flotante (Duplicar, Editar, Borrar). Borrar pide confirmación en un
    recuadro flotante junto a la fila (o bajo el botón), sin abrir otra ventana.
  - Al borrar un producto se quita de las listas en que aparece.
  - Un producto ya comprado (pagado) en alguna lista no se puede borrar ni cambiar de comercio (el nombre,
    la categoría y la subcategoría sí). Estas limitaciones desaparecen al borrar las listas en que se pagó.
  - Datos de versiones anteriores: los productos sin comercio pasan a uno llamado «Sin comercio»; los que
    no tenían precio quedan a 0 € (al editarlos se pide); la unidad (presentación) y las notas se descartan.
- **Categorías** (menú lateral): cada una con un nombre y sus subcategorías. Se crean, renombran (pulsando el
  nombre) y borran ahí. Al borrar una categoría sus productos quedan sin categoría; al borrar una subcategoría,
  se quedan solo con la categoría. Pulsar el número de productos abre el catálogo filtrado.
- **Listas de la compra**: nombre, fecha prevista y notas. Se les asignan productos:
  - Debajo de los totales, los filtros: en una línea el **comercio** («Todos los comercios» o uno) y el botón
    **Elegir productos**; debajo, el buscador «Añadir producto: escribe su nombre» a todo el ancho. En una
    lista hecha solo queda el comercio. Con un comercio elegido, la tabla y los totales muestran solo lo de
    ese comercio, el buscador y la ficha de un producto nuevo lo asumen por defecto y «Elegir productos»
    destaca sus productos.
  - En el buscador, «Crear el producto «…»» (cuando lo escrito no existe) crea el producto y abre su
    ventana de cantidad y descuentos: al cerrarla se añade a la lista, marcado (en el carrito) y seleccionado (si se acepta, con
    esos datos; si se cancela, con 1 unidad o 1 Kg/Lt). Mientras se edita la ficha desde esa ventana, la ventana
    se oculta, y al volver se adapta si el producto ha pasado a ser por peso o por volumen. Como no se está en un comercio, se
    elige en la ficha (con «Nuevo comercio…» para crearlo al momento). Al elegir o crear, el buscador queda
    vacío.
  - Escribiendo su nombre (↑ ↓ e Intro con el teclado); añadir uno que ya está suma una unidad.
  - Con **Elegir productos**: siempre se ven productos, de todos los comercios. Arriba, el campo
    **Categoría/Subcategoría** (el mismo de la ficha del producto, sin crear categorías: «Todas las
    categorías», cada categoría con su v si tiene subcategorías, y «Sin categoría») y, a la derecha, el botón
    de **ordenar** (flecha y el icono del orden elegido: A-Z por nombre, la caja por unidad, la pesa por kilo
    o la gota por litro; por defecto, por kilo). Al pulsarlo sale la lista de órdenes con su icono y su
    nombre. Se ordena de menor a mayor; al lado del precio se ve el de referencia y los que no tienen esa
    medida van al final. Si ninguno cumple el filtro, un aviso en rojo lo dice. Los que **ya están en la
    lista** se ven atenuados, con «✓ En la lista», y no se pueden elegir. Con un comercio elegido en la
    lista, sus productos se destacan (marca verde a la izquierda y el comercio en verde), pero se puede
    elegir cualquiera; si se elige uno de otro comercio, la lista quita su filtro de comercio para que se
    vea. Al pulsar un producto se añade a la lista y se cierra la ventana. Abajo: «N producto(s), M ya en la
    lista». Al volver a abrirla empieza por la última categoría y orden.
  - En la lista, cada producto va en dos o tres líneas (en el móvil y en el ordenador):
    - Arriba: la casilla de **seleccionado para comprar** (en el carrito) o, si ya se ha pagado, el icono
      de comprado; las unidades a comprar, el nombre y, a la derecha, el importe; con
      descuento, el de sin descuento tachado y el que se paga en verde y negrita. Al pasar el ratón (o
      mantener pulsado en una pantalla táctil) un tooltip muestra lo que sale por unidad, kilo y litro.
    - Debajo, en letra más pequeña: el comercio y las medidas con su precio de referencia calculado con el precio final (con los descuentos de la compra),
      p. ej. «Mercadona: 2 Ud 0,17 €/Ud | 300 Gr 1,13 €/Kg | 1,5 Lt 0,23 €/Lt». Solo las que tiene el
      producto; las unidades, solo si son más de 1. Cada medida va entera (no se parte).
    - Los descuentos: «Dto: 3 por 2 −12 % … −0,42 €», con el total en rojo y negrita. Si caben a
      continuación de las medidas van en esa misma línea, a la derecha; si no, en una tercera línea con
      «Dto:» a la izquierda y el total a la derecha.
    - Los seleccionados para comprar pasan al final, tachados, y tras ellos los ya pagados.
    - El **seleccionado** se distingue por su fondo verde claro: el último producto añadido (con el buscador,
      «Elegir productos» o creándolo desde el buscador), el último marcado o desmarcado como comprado, o el que se abre
      para cambiar sus datos. Al seleccionarse, la lista se desplaza para que se vea.
  - Pulsar un producto (fuera de su casilla) abre su **ventana** (a pantalla completa en el móvil), con el
    nombre del producto en la cabecera tras la flecha de volver (con cambios pide confirmación) y ✓ (aceptar):
    - «Editar el producto» (abre su ficha encima) y «Quitar el producto».
    - **Cantidad** (− / +). Con productos por peso o por volumen, en su lugar el **peso** (Kg ↔ Gr) o el
      **volumen** (Lt ↔ mL) que se compra: obligatorio y mayor que 0 (al añadirlo, 1 Kg o 1 Lt). Su importe es
      el precio por kilo o litro por lo que se compra, con el descuento del porcentaje (no hay «Segunda
      unidad» ni lote). En la fila se ve la medida delante del nombre («500 Gr») y debajo su €/Kg o €/Lt.
    - Debajo, a la derecha, el **precio**: «~~8,40 €~~ −3,00 € **5,40 €**» (el inicial tachado y el descuento
      total solo si hay descuentos; el final siempre en verde, en negrita y algo mayor).
    - Fila de la cantidad: «Cantidad − [7] + × **1,20 €**» (el precio del producto en negrita) y, a la derecha, el
      precio inicial (8,40 €); igual con el peso o el volumen («Peso [2,01 Kg] × **1,45 €/Kg**     2,91 €»).
    - **Descuentos** de esta compra (sin cabecera), en una rejilla con los valores pegados al texto y alineados entre sí («Precio de [2] x» hace de texto; recuadros para 3 cifras y, en el lote, para 2)
      (campos para 3 cifras) y, al final de cada uno activo, lo que quita («−0,60 €»). Se pueden combinar y cada
      uno tiene su casilla (escribir un valor la marca; vaciarlo la desmarca): «Descuento del xx %»,
      «Segunda unidad al xx %» (trae 50) y «Precio de [2] x [3]» (pagas 2 y te llevas 3; trae 2 x 3).
    - El importe aplica primero el lote (cada grupo de los que te llevas se paga como los que pagas y los que
      sobran a precio normal: «Precio de 2 x 3» con 3 → se pagan 2, con 4 → 3, con 6 → 4), luego la 2ª
      unidad por parejas sobre los que se pagan (3 a 12,34 € con «2 x 3» y la 2ª al 50 %: 12,34 + 6,17 €) y al
      final el porcentaje. El segundo número del lote (los que te
      llevas) es la cantidad mínima, y con «Segunda unidad» se compran al menos 2 (al activarlos, la cantidad
      sube sola). En la fila de la lista el lote se muestra como «3 por 2».
    - Con la lista hecha no se abre.
    - Si ya está pagado solo se puede consultar (y editar la ficha del producto): un aviso indica el precio
      al que se compró y no hay «Quitar el producto» ni ✓.
  - Los descuentos que tenían los productos en versiones anteriores se pasan, al cargar los datos, a ese
    producto en las listas pendientes cuya fecha estaba dentro de su periodo; en las listas hechas no.
  - Justo encima de los productos (bajo el buscador), los totales de lo que se ve (con el filtro de comercio,
    solo los de ese comercio), con los descuentos aplicados:
    **Estimado**, **Compra** (en verde) y **Ahorro** (en rojo). Mientras no haya ningún producto seleccionado
    para comprar, son de toda la lista: Estimado y Ahorro, todos los productos (también los ya comprados); Compra,
    los ya comprados. Al seleccionar alguno, los ya comprados dejan de contar: Estimado, los que
    quedan por comprar; Compra y Ahorro, solo los seleccionados. A la derecha, solo si hay seleccionados sin
    pagar, el botón de **comprados** (bolsa con ✓ y su número): pide confirmación en un recuadro flotante bajo el botón (sin abrir otra ventana; se
    cierra con «Cancelar», Esc, pulsando fuera o al desplazar) y «Comprados» marca como pagados los seleccionados. Al pagarse, cada uno guarda el precio y las medidas (unidades, peso y volumen) que
    tiene el producto en ese momento, para seguir la evolución de los precios (cambiar después la ficha del producto no le afecta), su casilla
    cambia por el icono de comprado y ya no se puede desmarcar, quitar de la lista ni cambiar su cantidad o
    descuentos. Un producto pagado se puede volver a añadir a la lista (va en otra fila).
  - **Modo marcar** (para ver los totales de varios productos): se entra manteniendo pulsado un producto
    (en el importe, en cambio, sale su tooltip). Las casillas de comprar y los iconos de comprado se cambian
    por casillas redondas azules de marcar, el botón de comprados se oculta, a la derecha de los totales sale
    «N marcado(s)» y los totales empiezan en 0: Estimado y Ahorro suman los marcados; Compra, los marcados
    que están en el carrito o ya comprados. Se van actualizando al marcar y desmarcar. Se sale pulsando un
    producto (sin abrir su ventana), tocando cualquier filtro (comercio, «Elegir productos» o el buscador)
    o con Esc.
  - La cabecera solo tiene el nombre (con la insignia «Hecha» y las notas, si las hay) y, arriba a la
    derecha, el lápiz, que abre la ventana de la lista: arriba sus acciones y debajo el nombre, la fecha
    prevista y las notas. Acciones: **Marcar la lista como hecha** la cierra (queda en el historial, de solo
    lectura; con productos sin seleccionar pide confirmación) y **Reabrir la lista** la vuelve a abrir;
    **Repetir la lista** crea una nueva con los mismos productos y unidades; **Borrar la lista** (pide
    confirmación).
  - La pantalla de listas filtra por estado (pendientes, hechas, todas), por periodo (esta semana, este mes,
    mes anterior, este año, de hoy en adelante) y por producto (las listas que lo contienen).
- **Menú lateral**: Listas de la compra, Comercios, Productos y Categorías; debajo, separadas por
  líneas, las listas pendientes (con lo comprado de cada una) y los comercios (con su número de productos),
  que abren cada una. Al pie están la **cuenta** (opcional) y **Exportar/Importar copia**: con una
  cuenta se ve el nombre, el estado de sincronización y «Cerrar sesión»; sin cuenta, «Continuar con
  Google». En el móvil, deslizar el dedo desde el borde izquierdo hacia el centro lo abre en cualquier
  pantalla, también con una ventana abierta (el menú se muestra encima de ella; Esc o deslizar hacia la
  izquierda lo cierran y la ventana sigue igual; elegir una opción del menú navega y la ventana se cierra).
- **Flecha de volver** («‹», al principio del título de cada pantalla): regresa a la pantalla anterior.
  Las pantallas abiertas desde el menú lateral, y la primera al abrir la app, no tienen anterior: en ellas
  la flecha muestra el menú lateral (en el ordenador, con el menú ya visible, no aparece). Cambiar los
  filtros de una pantalla no cuenta como pantalla nueva. Pulsar el título hace lo mismo que la flecha.
- **Ventanas** (producto, comercio, lista, renombrar categoría): no tienen pie; la cabecera empieza con la
  flecha de volver (‹, cancelar) y el título, con el mismo estilo que el de las pantallas (22 px, negrita,
  centrado con la flecha; pulsarlo hace lo mismo que la flecha) y, a la derecha, guardar (✓; Intro también guarda). Volver
  (flecha o Esc) con datos cambiados muestra un recuadro flotante bajo la flecha, «¿Descartar los
  cambios?», con «Seguir editando» y «Descartar»; sin cambios, cierra directamente. «Elegir productos»
  solo tiene la flecha.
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
