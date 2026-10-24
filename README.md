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

## Dónde se guardan los datos

De momento, **en el navegador** (almacenamiento local, clave `compras.datos`): no hace falta usuario,
pero los datos son de ese navegador y ese dispositivo. Si se abre en dos pestañas, los cambios de una
aparecen en la otra. **Exportar copia** e **Importar copia** (al pie del menú) guardan y recuperan todos
los datos en un archivo JSON.

Todo el acceso a los datos pasa por `src/app/core/almacen.ts` (interfaz `Almacen`). Para usar la aplicación
en varios dispositivos se añadirá un almacén en la nube (Firebase: Authentication y Firestore, como Cuentas
Claras) y una pantalla de acceso, sin cambiar el resto de la aplicación.

## Funcionamiento

- **Productos**: cada ficha es un producto tal como se compra: nombre, comercio, unidad (presentación:
  unidad, paquete, caja, botella…; se puede escribir otra), cantidad (unidades que trae), peso (g o kg),
  volumen (ml, cl o l), precio, fecha de incorporación, fecha de caducidad y notas. El mismo artículo en otro
  formato es otra ficha: «Croquetas, 1 unidad, 0,20 €» y «Croquetas, 8 unidades, 2,40 €».
  - Con el precio se calculan los **precios de referencia** para comparar: por unidad (si trae varias), por
    kilo y por litro.
  - La **caducidad** se marca: «Caducado» y «En N días» si caduca en los próximos 7 días.
  - La lista se filtra por nombre (sin distinguir mayúsculas ni tildes), comercio y caducidad.
  - Desde cada producto se puede **añadir a una lista** pendiente (o a una nueva).
  - Al borrar un producto se quita de las listas en que aparece.
- **Comercios**: agrupan los productos. Cada producto pertenece a uno solo (o a ninguno). Pulsar un comercio
  muestra sus productos. Se pueden crear también desde la ficha de un producto («+ Nuevo comercio…»). Al
  borrar un comercio, sus productos quedan sin comercio.
- **Listas de la compra**: nombre, fecha prevista y notas.
  - Los productos se añaden escribiendo su nombre (↑ ↓ e Intro con el teclado); si no existe, se crea ahí
    mismo. Añadir uno que ya está suma una unidad.
  - Se ven **agrupados por comercio**, con las unidades a comprar (− / +), el importe y la casilla de
    **comprado**. «Ocultar los comprados» se recuerda en cada dispositivo.
  - Totales: estimado, comprado y lo que falta (los productos sin precio no suman y se avisa).
  - **Hecha** la cierra (queda en el historial, de solo lectura) y **Reabrir** la vuelve a abrir.
    **Repetir** crea una lista nueva con los mismos productos y unidades.
  - La pantalla de listas filtra por estado (pendientes, hechas, todas), por periodo (esta semana, este mes,
    mes anterior, este año, de hoy en adelante) y por producto (las listas que lo contienen).
  - El menú lateral muestra las listas pendientes con lo comprado de cada una.
- Los importes se guardan en céntimos (enteros) para evitar errores de redondeo.

## Estructura

```
src/app/core/        modelos, utilidades (formato, precios de referencia, validación), almacén y estado (DatosStore)
src/app/shared/      modal, confirmaciones/avisos, iconos, logo, menú lateral, preferencias, versión nueva (PWA)
src/app/pages/       listas (lista, detalle, buscador de productos), productos y comercios
src/styles.scss      estilos generales (los mismos de Cuentas Claras)
src/pantallas.scss   estilos de las pantallas
```
