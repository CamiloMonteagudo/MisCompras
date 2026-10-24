import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { DatosStore } from './core/datos.store';
import { ActualizacionService } from './shared/actualizacion.service';
import { DialogosService } from './shared/dialogos.service';
import { DisposicionService } from './shared/disposicion.service';
import { Icono } from './shared/icono';
import { Logo } from './shared/logo';
import { Modal } from './shared/modal';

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
  protected readonly dialogos = inject(DialogosService);
  protected readonly disposicion = inject(DisposicionService);
  protected readonly actualizacion = inject(ActualizacionService);

  /** En modo estrecho, elegir cualquier opción del menú lo vuelve a ocultar. */
  protected alPulsarMenu(evento: MouseEvent): void {
    if (this.disposicion.estrecho() && (evento.target as HTMLElement).closest('a, button')) {
      this.disposicion.cerrarCajon();
    }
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
