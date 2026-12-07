import { Component, effect, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AutenticacionService } from './core/autenticacion.service';
import { DatosStore, EstadoSincronizacion } from './core/datos.store';
import { ActualizacionService } from './shared/actualizacion.service';
import { DialogosService } from './shared/dialogos.service';
import { DisposicionService } from './shared/disposicion.service';
import { escucharGestoMenu } from './shared/gesto-menu';
import { devolverMenu } from './shared/menu-en-ventana';
import { NavegacionService } from './shared/navegacion.service';
import { Icono } from './shared/icono';
import { Logo } from './shared/logo';
import { Modal } from './shared/modal';

const TEXTOS_SINCRONIZACION: Record<EstadoSincronizacion, string> = {
  local: 'Solo en este dispositivo',
  conectando: 'Conectando…',
  guardando: 'Guardando…',
  sincronizado: 'Sincronizado',
  'sin-conexion': 'Sin conexión; se guardará al reconectar',
  error: 'Error de sincronización',
};

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Modal, Icono, Logo],
  templateUrl: './app.html',
  host: {
    '(document:keydown.escape)': 'disposicion.cerrarCajon()',
    '(window:resize)': 'disposicion.revisarAncho()',
  },
})
export class App {
  protected readonly store = inject(DatosStore);
  protected readonly autenticacion = inject(AutenticacionService);
  protected readonly dialogos = inject(DialogosService);
  protected readonly disposicion = inject(DisposicionService);
  protected readonly actualizacion = inject(ActualizacionService);

  constructor() {
    // En el móvil, deslizar desde el borde izquierdo abre el menú (y hacia la izquierda lo cierra).
    escucharGestoMenu();
    // Abierto sobre una ventana, el menú está dentro de ella: al cerrarse vuelve a su sitio.
    effect(() => {
      if (!this.disposicion.estrecho() || !this.disposicion.cajonAbierto()) devolverMenu();
    });
    // Desde el arranque, para que la primera pantalla quede como raíz de la flecha de volver.
    inject(NavegacionService);
  }

  /** En modo estrecho, elegir cualquier opción del menú lo vuelve a ocultar. */
  protected alPulsarMenu(evento: MouseEvent): void {
    if (this.disposicion.estrecho() && (evento.target as HTMLElement).closest('a, button')) {
      this.disposicion.cerrarCajon();
    }
  }

  protected textoSincronizacion(): string {
    return TEXTOS_SINCRONIZACION[this.store.sincronizacion()];
  }

  protected async entrarConGoogle(): Promise<void> {
    await this.autenticacion.iniciarConGoogle();
  }

  protected async empezarDeCero(): Promise<void> {
    const ok = await this.dialogos.confirmar({
      titulo: 'Empezar de cero',
      mensaje:
        'Se borrarán los datos guardados en este navegador y no se podrán recuperar. ' +
        'Si tienes una copia de seguridad, cancela e impórtala.',
      aceptar: 'Borrar y empezar',
      peligro: true,
    });
    if (ok) this.store.empezarDeCeroLocal();
  }

  protected async cerrarSesion(): Promise<void> {
    const ok = await this.dialogos.confirmar({
      titulo: 'Cerrar sesión',
      mensaje:
        'Tus datos seguirán guardados en tu cuenta de Google. Al cerrar sesión, la aplicación volverá al modo local de este navegador.',
      aceptar: 'Cerrar sesión',
    });
    if (!ok) return;
    await this.autenticacion.cerrarSesion();
    if (this.autenticacion.error()) this.dialogos.avisar(this.autenticacion.error()!, 'error');
  }

  protected exportar(): void {
    this.store.exportarCopia();
    this.dialogos.avisar('Copia de seguridad descargada.');
  }

  protected async importar(): Promise<void> {
    try {
      const copia = await this.store.leerCopia();
      if (!copia) return;
      const ok = await this.dialogos.confirmar({
        titulo: 'Importar copia de seguridad',
        mensaje:
          `La copia contiene ${copia.productos.length} producto(s), ${copia.comercios.length} comercio(s) ` +
          `y ${copia.listas.length} lista(s).\n\n` +
          'Se reemplazarán TODOS los datos actuales. Te recomendamos exportar antes una copia de los datos actuales.',
        aceptar: 'Reemplazar datos',
        peligro: true,
      });
      if (!ok) return;
      this.store.reemplazarDatos(copia);
      this.dialogos.avisar('Copia de seguridad importada.');
    } catch (e) {
      this.dialogos.avisar(`No se pudo importar: ${(e as Error).message}`, 'error');
    }
  }
}
