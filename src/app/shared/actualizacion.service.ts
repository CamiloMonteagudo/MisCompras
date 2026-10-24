import { Injectable, inject, signal } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';

/** Cada cuánto se busca una versión nueva mientras la aplicación está abierta. */
const INTERVALO = 30 * 60 * 1000;

/**
 * Versiones nuevas de la aplicación web (PWA). El service worker guarda la aplicación en el
 * dispositivo (abre sin conexión) y descarga en segundo plano las versiones nuevas; cuando hay
 * una lista se muestra el aviso "Hay una versión nueva" para cargarla. Se busca al abrir, al
 * volver a la aplicación (p. ej. en el móvil) y cada 30 minutos.
 */
@Injectable({ providedIn: 'root' })
export class ActualizacionService {
  private readonly sw = inject(SwUpdate);

  /** Hay una versión nueva descargada, lista para cargarse. */
  readonly disponible = signal(false);

  constructor() {
    if (!this.sw.isEnabled) return;
    this.sw.versionUpdates.subscribe((e) => {
      if (e.type === 'VERSION_READY') this.disponible.set(true);
    });
    // Si la versión guardada quedó inservible (p. ej. se borró parte de la caché), se recarga.
    this.sw.unrecoverable.subscribe(() => location.reload());
    const comprobar = () => void this.sw.checkForUpdate().catch(() => {});
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') comprobar();
    });
    setInterval(comprobar, INTERVALO);
  }

  /** Activa la versión nueva y recarga la aplicación. */
  async actualizar(): Promise<void> {
    try {
      await this.sw.activateUpdate();
    } finally {
      location.reload();
    }
  }

  descartar(): void {
    this.disponible.set(false);
  }
}
