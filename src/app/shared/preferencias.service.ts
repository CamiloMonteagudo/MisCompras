import { Injectable, effect, signal } from '@angular/core';

interface Preferencias {
  /** Menú lateral visible cuando la ventana es ancha (en estrecha se oculta solo). */
  lateralVisible: boolean;
}

const CLAVE = 'compras.preferencias';
const POR_DEFECTO: Preferencias = { lateralVisible: true };

/**
 * Preferencias de la interfaz. Se guardan en el almacenamiento local de la ventana
 * (persisten entre sesiones en cada dispositivo); no forman parte de los datos.
 */
@Injectable({ providedIn: 'root' })
export class PreferenciasService {
  private readonly prefs = signal<Preferencias>(leer());

  readonly lateralVisible = () => this.prefs().lateralVisible;

  constructor() {
    effect(() => localStorage.setItem(CLAVE, JSON.stringify(this.prefs())));
  }

  mostrarLateral(visible: boolean): void {
    this.prefs.update((p) => ({ ...p, lateralVisible: visible }));
  }
}

function leer(): Preferencias {
  try {
    // Solo las preferencias que existen (las de versiones anteriores se descartan).
    const guardadas = JSON.parse(localStorage.getItem(CLAVE) ?? '{}');
    return { lateralVisible: guardadas.lateralVisible ?? POR_DEFECTO.lateralVisible };
  } catch {
    return POR_DEFECTO;
  }
}
