import { Injectable, effect, signal } from '@angular/core';

interface Preferencias {
  /** Menú lateral visible cuando la ventana es ancha (en estrecha se oculta solo). */
  lateralVisible: boolean;
  /** En una lista de la compra, ocultar los productos ya comprados. */
  ocultarComprados: boolean;
}

const CLAVE = 'compras.preferencias';
const POR_DEFECTO: Preferencias = { lateralVisible: true, ocultarComprados: false };

/**
 * Preferencias de la interfaz. Se guardan en el almacenamiento local de la ventana
 * (persisten entre sesiones en cada dispositivo); no forman parte de los datos.
 */
@Injectable({ providedIn: 'root' })
export class PreferenciasService {
  private readonly prefs = signal<Preferencias>(leer());

  readonly lateralVisible = () => this.prefs().lateralVisible;
  readonly ocultarComprados = () => this.prefs().ocultarComprados;

  constructor() {
    effect(() => localStorage.setItem(CLAVE, JSON.stringify(this.prefs())));
  }

  mostrarLateral(visible: boolean): void {
    this.prefs.update((p) => ({ ...p, lateralVisible: visible }));
  }

  alternarComprados(): void {
    this.prefs.update((p) => ({ ...p, ocultarComprados: !p.ocultarComprados }));
  }
}

function leer(): Preferencias {
  try {
    return { ...POR_DEFECTO, ...JSON.parse(localStorage.getItem(CLAVE) ?? '{}') };
  } catch {
    return POR_DEFECTO;
  }
}
