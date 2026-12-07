/**
 * El menú lateral sobre una ventana abierta (móvil).
 *
 * Con un <dialog> modal abierto, todo lo que está fuera de él queda inerte y por debajo (aunque se
 * muestre en la capa superior). Para que el menú se vea y se pueda usar encima de una ventana, mientras
 * está abierto se traslada (con un velo) dentro de la ventana de más arriba, y al cerrarse vuelve a su
 * sitio. Angular conserva la referencia al elemento, así que sigue funcionando igual dentro y fuera.
 */

const ID_MENU = 'menu-lateral';

let origen: { menu: HTMLElement; padre: Node; siguiente: Node | null } | null = null;
let velo: HTMLElement | null = null;

/** La ventana (diálogo) abierta de más arriba, si la hay. */
export function ventanaAbierta(): HTMLDialogElement | null {
  const abiertas = document.querySelectorAll<HTMLDialogElement>('dialog[open]');
  return abiertas[abiertas.length - 1] ?? null;
}

/** Lleva el menú dentro de la ventana abierta de más arriba (si la hay). `cerrar` se llama al pulsar el velo. */
export function llevarMenuAVentana(cerrar: () => void): void {
  const ventana = ventanaAbierta();
  const menu = document.getElementById(ID_MENU);
  if (!ventana || !menu || menu.parentNode === ventana) return;
  if (!origen) origen = { menu, padre: menu.parentNode!, siguiente: menu.nextSibling };
  velo ??= Object.assign(document.createElement('div'), { className: 'velo velo-ventana' });
  velo.onclick = cerrar;
  ventana.append(velo, menu);
  menu.classList.add('en-ventana');
}

/** Devuelve el menú a su sitio (también si la ventana en la que estaba ya no existe). */
export function devolverMenu(): void {
  if (!origen) return;
  velo?.remove();
  origen.menu.classList.remove('en-ventana');
  origen.padre.insertBefore(origen.menu, origen.siguiente);
  origen = null;
}

/** El menú está dentro de esta ventana. */
export function menuDentroDe(ventana: HTMLElement): boolean {
  return !!origen && ventana.contains(origen.menu);
}
