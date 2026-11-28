import { InjectionToken } from '@angular/core';
import { DatosCompras } from './modelos';
import { hoyIso } from './utilidades';

/**
 * Dónde se guardan los datos. En modo local, en el navegador (AlmacenLocal); con una cuenta,
 * DatosStore usa además Firestore (ver DatosStore) manteniendo esta copia local como caché.
 */
export interface Almacen {
  /** Los datos guardados (sin validar), o null si aún no hay ninguno. */
  cargar(): Promise<unknown | null>;
  guardar(datos: DatosCompras): Promise<void>;
  /** Avisa cuando los datos cambian desde fuera (otra pestaña). Devuelve cómo dejar de escuchar. */
  alCambiarFuera(aviso: () => void): () => void;
}

/** Datos del modo local (sin cuenta). */
export const CLAVE_DATOS = 'compras.datos';

/** Copia local de los datos de una cuenta, separada por uid para no mezclar usuarios. */
export const claveDatosCuenta = (uid: string): string => `${CLAVE_DATOS}.${uid}`;

/** Cuenta a la que se han asociado los datos del modo local (para no pasarlos a otra cuenta). */
export const CLAVE_DUENO = 'compras.datos.dueno';

/** Lee y deserializa una copia local. Lanza un error si el JSON no es válido. */
export function leerDatosLocales(clave: string): unknown | null {
  const texto = localStorage.getItem(clave);
  return texto ? JSON.parse(texto) : null;
}

export function guardarDatosLocales(clave: string, datos: DatosCompras): void {
  localStorage.setItem(clave, JSON.stringify(datos));
}

export function borrarDatosLocales(clave: string): void {
  localStorage.removeItem(clave);
}

export function leerDuenoLocal(): string | null {
  return localStorage.getItem(CLAVE_DUENO);
}

export function guardarDuenoLocal(uid: string): void {
  localStorage.setItem(CLAVE_DUENO, uid);
}

export function borrarDuenoLocal(): void {
  localStorage.removeItem(CLAVE_DUENO);
}

/** Datos en el almacenamiento local del navegador: solo en este dispositivo y navegador. */
export class AlmacenLocal implements Almacen {
  constructor(private readonly clave = CLAVE_DATOS) {}

  async cargar(): Promise<unknown | null> {
    return leerDatosLocales(this.clave);
  }

  async guardar(datos: DatosCompras): Promise<void> {
    guardarDatosLocales(this.clave, datos);
  }

  alCambiarFuera(aviso: () => void): () => void {
    const oyente = (e: StorageEvent) => {
      if (e.key === this.clave) aviso();
    };
    window.addEventListener('storage', oyente);
    return () => window.removeEventListener('storage', oyente);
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
