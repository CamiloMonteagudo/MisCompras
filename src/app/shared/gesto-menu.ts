import { DestroyRef, inject } from '@angular/core';
import { DisposicionService } from './disposicion.service';
import { llevarMenuAVentana } from './menu-en-ventana';

/** Franja del borde izquierdo (px) desde la que se puede empezar a arrastrar para abrir el menú. */
const BORDE = 30;
/** Recorrido horizontal mínimo (px) para que cuente como deslizamiento. */
const RECORRIDO = 50;

/**
 * Gestos táctiles del menú lateral en ventana estrecha (móvil), en cualquier pantalla:
 * - Deslizar el dedo desde el borde izquierdo hacia el centro lo abre.
 * - Con el menú abierto, deslizar hacia la izquierda lo cierra.
 * Funciona también con una ventana (diálogo) abierta: el menú se muestra sobre ella (ver menu-en-ventana).
 * No actúa si el gesto es más vertical que horizontal (desplazar la página). Los oyentes son pasivos: no interfieren con el desplazamiento.
 * Se llama en un contexto de inyección (el constructor del componente raíz).
 */
export function escucharGestoMenu(): void {
  const disposicion = inject(DisposicionService);
  let inicio: { x: number; y: number; abrir: boolean } | null = null;

  const alEmpezar = (e: TouchEvent) => {
    inicio = null;
    if (e.touches.length !== 1 || !disposicion.estrecho()) return;
    const { clientX: x, clientY: y } = e.touches[0];
    const abierto = disposicion.cajonAbierto();
    if (!abierto && x > BORDE) return;
    inicio = { x, y, abrir: !abierto };
  };

  const alMover = (e: TouchEvent) => {
    if (!inicio) return;
    const dx = e.touches[0].clientX - inicio.x;
    const dy = e.touches[0].clientY - inicio.y;
    // Más vertical que horizontal: es un desplazamiento de la página, no el gesto.
    if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 10) {
      inicio = null;
      return;
    }
    if (inicio.abrir && dx >= RECORRIDO) {
      disposicion.mostrarLateral();
      llevarMenuAVentana(() => disposicion.cerrarCajon());
      inicio = null;
    } else if (!inicio.abrir && dx <= -RECORRIDO) {
      disposicion.cerrarCajon();
      inicio = null;
    }
  };

  const alTerminar = () => (inicio = null);

  const opciones = { passive: true } as const;
  document.addEventListener('touchstart', alEmpezar, opciones);
  document.addEventListener('touchmove', alMover, opciones);
  document.addEventListener('touchend', alTerminar, opciones);
  document.addEventListener('touchcancel', alTerminar, opciones);
  inject(DestroyRef).onDestroy(() => {
    document.removeEventListener('touchstart', alEmpezar);
    document.removeEventListener('touchmove', alMover);
    document.removeEventListener('touchend', alTerminar);
    document.removeEventListener('touchcancel', alTerminar);
  });
}
