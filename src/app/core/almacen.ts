import { InjectionToken } from '@angular/core';
import { DatosCompras } from './modelos';
import { hoyIso } from './utilidades';

/**
 * Dónde se guardan los datos. De momento, en el navegador (AlmacenLocal); cuando la aplicación
 * se use en varios dispositivos se sustituirá por uno en la nube (Firebase, como Cuentas Claras)
 * sin cambiar el resto de la aplicación.
 */
export interface Almacen {
  /** Los datos guardados (sin validar), o null si aún no hay ninguno. */
  cargar(): Promise<unknown | null>;
  guardar(datos: DatosCompras): Promise<void>;
  /** Avisa cuando los datos cambian desde fuera (otra pestaña u otro dispositivo). */
  alCambiarFuera(aviso: () => void): void;
}

const CLAVE = 'compras.datos';

/** Datos en el almacenamiento local del navegador: solo en este dispositivo y navegador. */
export class AlmacenLocal implements Almacen {
  async cargar(): Promise<unknown | null> {
    const texto = localStorage.getItem(CLAVE);
    return texto ? JSON.parse(texto) : null;
  }

  async guardar(datos: DatosCompras): Promise<void> {
    localStorage.setItem(CLAVE, JSON.stringify(datos));
  }

  alCambiarFuera(aviso: () => void): void {
    window.addEventListener('storage', (e) => {
      if (e.key === CLAVE) aviso();
    });
  }
}

export const ALMACEN = new InjectionToken<Almacen>('Almacen', {
  providedIn: 'root',
  factory: () => new AlmacenLocal(),
});

// ---------------------------------------------------------------------------
// Copias de seguridad (archivo JSON)
// ---------------------------------------------------------------------------

/** Descarga los datos como archivo JSON («compras-copia-aaaa-mm-dd.json»). */
export function exportarArchivo(datos: DatosCompras): void {
  const blob = new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' });
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(blob);
  enlace.download = `compras-copia-${hoyIso()}.json`;
  enlace.click();
  URL.revokeObjectURL(enlace.href);
}

/** Pide un archivo JSON y devuelve su contenido (null si se cancela). */
export function importarArchivo(): Promise<unknown | null> {
  return new Promise((resolver, rechazar) => {
    const entrada = document.createElement('input');
    entrada.type = 'file';
    entrada.accept = '.json,application/json';
    entrada.addEventListener('cancel', () => resolver(null));
    entrada.addEventListener('change', async () => {
      const archivo = entrada.files?.[0];
      if (!archivo) return resolver(null);
      try {
        resolver(JSON.parse(await archivo.text()));
      } catch {
        rechazar(new Error('El archivo seleccionado no es un JSON válido.'));
      }
    });
    entrada.click();
  });
}
