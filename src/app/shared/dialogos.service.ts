import { Injectable, signal } from '@angular/core';

export interface PeticionConfirmacion {
  titulo: string;
  mensaje: string;
  aceptar: string;
  /** Texto del botón que descarta (por defecto, "Cancelar"). */
  cancelar: string;
  peligro: boolean;
}

export interface Aviso {
  texto: string;
  tipo: 'ok' | 'error';
}

/** Confirmaciones modales y avisos breves, mostrados por el componente raíz. */
@Injectable({ providedIn: 'root' })
export class DialogosService {
  readonly confirmacion = signal<PeticionConfirmacion | null>(null);
  readonly aviso = signal<Aviso | null>(null);

  private resolver: ((valor: boolean) => void) | null = null;
  private temporizador?: ReturnType<typeof setTimeout>;

  confirmar(opciones: Partial<PeticionConfirmacion> & Pick<PeticionConfirmacion, 'titulo' | 'mensaje'>): Promise<boolean> {
    this.resolver?.(false);
    this.confirmacion.set({ aceptar: 'Aceptar', cancelar: 'Cancelar', peligro: false, ...opciones });
    return new Promise((r) => (this.resolver = r));
  }

  responder(valor: boolean): void {
    this.confirmacion.set(null);
    this.resolver?.(valor);
    this.resolver = null;
  }

  avisar(texto: string, tipo: Aviso['tipo'] = 'ok'): void {
    clearTimeout(this.temporizador);
    this.aviso.set({ texto, tipo });
    this.temporizador = setTimeout(() => this.aviso.set(null), tipo === 'error' ? 6000 : 3500);
  }
}
