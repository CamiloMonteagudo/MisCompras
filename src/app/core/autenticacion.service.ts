import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Auth, authState } from '@angular/fire/auth';
import {
  GoogleAuthProvider,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';

/** Datos de la cuenta que necesita la interfaz. */
export interface Usuario {
  uid: string;
  nombre: string;
  email: string;
  foto: string | null;
}

/**
 * Acceso con Google (el único método de registro). Es opcional: sin cuenta, la aplicación
 * funciona en modo local. La primera vez que se entra con Google se crea la cuenta.
 */
@Injectable({ providedIn: 'root' })
export class AutenticacionService {
  private readonly auth = inject(Auth, { optional: true });

  /** undefined mientras Firebase comprueba la sesión; null si no hay cuenta. */
  readonly usuario = signal<Usuario | null | undefined>(this.auth ? undefined : null);
  readonly iniciandoSesion = signal(false);
  readonly error = signal<string | null>(null);

  /** false si falta la configuración de Firebase: la aplicación sigue en modo local. */
  readonly disponible = computed(() => this.auth !== null);

  constructor() {
    if (!this.auth) return;
    const auth = this.auth;

    authState(auth)
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (usuario) => this.usuario.set(usuario ? aUsuario(usuario) : null),
        error: (e) => {
          this.error.set(mensajeAutenticacion(e));
          // Sin sesión utilizable, la aplicación sigue funcionando en local.
          this.usuario.set(null);
        },
      });

    // Vuelta de un acceso por redirección (navegadores que bloquean ventanas emergentes).
    void getRedirectResult(auth).catch((e) => this.error.set(mensajeAutenticacion(e)));
  }

  /** Abre el acceso de Google. Devuelve true si se ha iniciado la sesión. */
  async iniciarConGoogle(): Promise<boolean> {
    if (!this.auth) {
      this.error.set('La sincronización no está configurada.');
      return false;
    }
    this.iniciandoSesion.set(true);
    this.error.set(null);
    const proveedor = new GoogleAuthProvider();
    proveedor.setCustomParameters({ prompt: 'select_account' });

    try {
      await signInWithPopup(this.auth, proveedor);
      return true;
    } catch (e) {
      const codigo = codigoError(e);
      // Cerrar la ventana o cancelar el acceso no es un error que haya que mostrar.
      if (codigo === 'auth/popup-closed-by-user' || codigo === 'auth/cancelled-popup-request')
        return false;

      // Algunos navegadores (Safari en iPhone instalado) no permiten ventanas emergentes.
      if (
        codigo === 'auth/popup-blocked' ||
        codigo === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          await signInWithRedirect(this.auth, proveedor);
          return false;
        } catch (e2) {
          this.error.set(mensajeAutenticacion(e2));
          return false;
        }
      }

      this.error.set(mensajeAutenticacion(e));
      return false;
    } finally {
      this.iniciandoSesion.set(false);
    }
  }

  async cerrarSesion(): Promise<void> {
    if (!this.auth) return;
    this.error.set(null);
    try {
      await signOut(this.auth);
    } catch (e) {
      this.error.set(mensajeAutenticacion(e));
    }
  }

  limpiarError(): void {
    this.error.set(null);
  }
}

function aUsuario(usuario: User): Usuario {
  return {
    uid: usuario.uid,
    nombre: usuario.displayName || usuario.email || 'Tu cuenta',
    email: usuario.email || '',
    foto: usuario.photoURL,
  };
}

function codigoError(error: unknown): string {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code: unknown }).code)
    : '';
}

function mensajeAutenticacion(error: unknown): string {
  const codigo = codigoError(error);
  const texto = error instanceof Error ? error.message : '';
  if (codigo.startsWith('auth/api-key-not-valid')) {
    return 'La configuración de Firebase no es válida. Revisa los datos del proyecto.';
  }

  // El navegador pierde el estado de la ventana de Google (cookies de terceros, incógnito o
  // ventanas emergentes abiertas como pestañas independientes).
  if (texto.includes('missing initial state') || codigo === 'auth/web-storage-unsupported') {
    return 'No se pudo completar el acceso en este navegador. Inténtalo en una ventana normal (no incógnito) y permite las cookies de terceros.';
  }

  switch (codigo) {
    case 'auth/popup-blocked':
      return 'El navegador bloqueó la ventana de Google. Permite las ventanas emergentes e inténtalo de nuevo.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Se canceló el acceso con Google.';
    case 'auth/unauthorized-domain':
      return 'Este dominio no está autorizado para acceder con Google. Revisa la configuración de Firebase.';
    case 'auth/operation-not-allowed':
      return 'El acceso con Google no está activado en Firebase.';
    case 'auth/network-request-failed':
      return 'No se pudo conectar. Comprueba la conexión a Internet e inténtalo de nuevo.';
    case 'auth/too-many-requests':
      return 'Se han hecho demasiados intentos. Espera un momento e inténtalo de nuevo.';
    case 'auth/invalid-api-key':
    case 'auth/configuration-not-found':
      return 'La configuración de Firebase no es válida. Revisa los datos del proyecto.';
    default:
      return error instanceof Error ? error.message : 'No se pudo completar el acceso con Google.';
  }
}
