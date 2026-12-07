import { Injectable, inject, signal } from '@angular/core';
import { Location } from '@angular/common';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import { DisposicionService } from './disposicion.service';

const ruta = (url: string) => url.split(/[?#]/)[0];

/**
 * Pila de pantallas de la app para la flecha de volver de las cabeceras.
 * - Las pantallas que se abren desde el menú lateral, y la primera al abrir la app, son la raíz: desde
 *   ellas, volver muestra el menú lateral.
 * - Las que se abren desde otra pantalla se apilan: volver regresa a la anterior (historial del navegador,
 *   para que el botón atrás del móvil haga lo mismo).
 * - Cambiar solo los parámetros (filtros) no apila: se queda en la misma pantalla.
 */
@Injectable({ providedIn: 'root' })
export class NavegacionService {
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly disposicion = inject(DisposicionService);

  private pila: string[] = [];
  /** Se ha pulsado un enlace del menú lateral (justo antes de navegar). */
  private desdeMenu = false;
  /** Datos de la navegación en curso (al empezar). */
  private enCurso = { menu: false, historial: false, reemplazar: false };

  /** Hay una pantalla anterior a la que volver. */
  readonly puedeVolver = signal(false);

  constructor() {
    // Fase de captura: antes de que el enlace (routerLink) navegue.
    document.addEventListener(
      'click',
      (e) => {
        if (!(e.target as Element | null)?.closest?.('#menu-lateral a')) return;
        this.desdeMenu = true;
        // Si el enlace no navega (ya se está en esa pantalla), no debe afectar a la siguiente.
        setTimeout(() => (this.desdeMenu = false));
      },
      true,
    );
    this.router.events.subscribe((e) => {
      if (e instanceof NavigationStart) {
        this.enCurso = {
          menu: this.desdeMenu,
          historial: e.navigationTrigger === 'popstate' || e.navigationTrigger === 'hashchange',
          reemplazar: !!this.router.currentNavigation()?.extras.replaceUrl,
        };
        this.desdeMenu = false;
      } else if (e instanceof NavigationEnd) {
        this.registrar(e.urlAfterRedirects);
      }
    });
  }

  private registrar(url: string): void {
    const { menu, historial, reemplazar } = this.enCurso;
    const pila = this.pila;
    const actual = pila.at(-1);
    if (menu || !actual) {
      this.pila = [url];
    } else if (historial) {
      // Atrás (o adelante) del navegador: si es la anterior, se desapila; si no, empieza de nuevo.
      const anterior = pila.at(-2);
      if (anterior && ruta(anterior) === ruta(url)) {
        pila.pop();
        pila[pila.length - 1] = url;
      } else {
        this.pila = [url];
      }
    } else if (reemplazar || ruta(actual) === ruta(url)) {
      pila[pila.length - 1] = url;
    } else {
      pila.push(url);
    }
    this.puedeVolver.set(this.pila.length > 1);
  }

  /** Flecha de volver: a la pantalla anterior o, si no hay, muestra el menú lateral. */
  volver(): void {
    if (this.pila.length > 1) this.location.back();
    else this.disposicion.mostrarLateral();
  }

  /**
   * Salir de una pantalla que ya no existe (p. ej. al borrar su lista): a la anterior si la hay o, si
   * no, a `porDefecto` sustituyéndola (para que atrás no vuelva a ella).
   */
  salir(porDefecto: string): void {
    if (this.pila.length > 1) this.location.back();
    else void this.router.navigateByUrl(porDefecto, { replaceUrl: true });
  }
}
