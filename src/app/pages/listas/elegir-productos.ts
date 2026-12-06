import { Component, OnInit, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DatosStore } from '../../core/datos.store';
import { ListaCompra, Producto } from '../../core/modelos';
import {
  ORDENES_PRODUCTOS,
  OrdenProductos,
  describirFormato,
  normalizar,
  ordenarProductos,
  preciosReferencia,
} from '../../core/utilidades';
import { formatearEuros } from '../../shared/formato.pipes';
import { Precio } from '../../shared/precio';
import { Icono } from '../../shared/icono';
import { Modal } from '../../shared/modal';
import { OpcionSelector, Selector } from '../../shared/selector';

/** Valor de los selectores para los productos sin categoría o sin subcategoría. */
const NINGUNA = '__ninguna__';

/** Última categoría y subcategoría elegidas: al volver a abrir la ventana se empieza por ellas. */
let ultima: { categoria: string; subcategoria: string; orden: OrdenProductos } = {
  categoria: '',
  subcategoria: '',
  orden: 'nombre',
};

/**
 * Añadir productos a una lista: se elige una categoría y una subcategoría y se muestran sus productos que
 * aún no están en la lista (se pueden filtrar por nombre y ordenar). Al pulsar uno se añade a la lista
 * y se cierra la ventana.
 */
@Component({
  selector: 'app-elegir-productos',
  imports: [Modal, Precio, RouterLink, FormsModule, Icono, Selector],
  template: `
    <app-modal titulo="Productos de la lista" (cerrar)="cerrar.emit()">
      <div class="modal-contenido">
        @if (comercioId()) {
          <p class="ayuda elegir-comercio-filtro">
            Solo productos de {{ store.comercio(comercioId())?.nombre }}.
          </p>
        }
        @if (base().length) {
          <div class="fila-campos">
            <div class="campo">
              <span>Categoría</span>
              <app-selector
                etiqueta="Categoría"
                vacio="— Elige una categoría —"
                [autofoco]="true"
                [opciones]="opcionesCategoria()"
                [ngModel]="categoria()"
                (ngModelChange)="elegirCategoria($event ?? '')"
              />
            </div>
            <div class="campo">
              <span>Subcategoría</span>
              <app-selector
                etiqueta="Subcategoría"
                vacio="— Elige una subcategoría —"
                [opciones]="opcionesSubcategoria()"
                [deshabilitado]="!categoria() || categoria() === ninguna"
                [ngModel]="subcategoria()"
                (ngModelChange)="subcategoria.set($event ?? '')"
              />
            </div>
          </div>

          @if (delGrupo(); as grupo) {
            <section class="elegir-grupo">
              <header class="elegir-comercio">
                <label class="buscador elegir-filtro">
                  <app-icono nombre="buscar" />
                  <input
                    type="search"
                    placeholder="Filtrar por nombre"
                    aria-label="Filtrar por nombre"
                    [ngModel]="filtro()"
                    (ngModelChange)="filtro.set($event)"
                  />
                </label>
                <div class="selector-orden" title="Ordenar de menor a mayor">
                  <app-icono nombre="ordenar" />
                  <app-selector
                    etiqueta="Ordenar por"
                    [opciones]="opcionesOrden()"
                    [ngModel]="orden()"
                    (ngModelChange)="orden.set($any($event))"
                  />
                </div>
              </header>
              @for (p of visibles(); track p.id) {
                <button
                  type="button"
                  class="elegir-producto"
                  title="Añadir a la lista"
                  (click)="anadir(p)"
                >
                  <span class="celda-nombre">
                    <span>{{ p.nombre }}</span>
                    <span class="texto-suave detalle">{{ detalle(p) }}</span>
                  </span>
                  <span class="elegir-precio num">
                    <app-precio [producto]="p" [fecha]="lista().fecha" />
                    @if (referencia(p); as ref) {
                      <span class="texto-suave detalle" [class.negrita]="orden() !== 'nombre'">{{
                        ref
                      }}</span>
                    }
                  </span>
                </button>
              } @empty {
                <p class="texto-suave elegir-pista">
                  @if (grupo.length === seleccionados()) {
                    Todos los productos de aquí ya están en la lista.
                  } @else {
                    Ningún producto que falte en la lista contiene «{{ filtro() }}».
                  }
                </p>
              }
            </section>
          } @else {
            <p class="texto-suave elegir-pista">
              {{
                categoria()
                  ? 'Elige una subcategoría para ver sus productos.'
                  : 'Elige una categoría y una subcategoría para ver sus productos.'
              }}
            </p>
          }
        } @else {
          <p class="texto-suave">
            @if (comercioId()) {
              Este comercio aún no tiene productos.
            } @else {
              Aún no hay productos. Créalos dentro de su comercio, en
              <a routerLink="/comercios" (click)="cerrar.emit()">Comercios</a>.
            }
          </p>
        }
      </div>
      <footer class="modal-pie">
        <span class="texto-suave pie-cuenta">
          @if (delGrupo(); as grupo) {
            De {{ grupo.length }} producto(s) {{ seleccionados() }} seleccionados
          }
        </span>
      </footer>
    </app-modal>
  `,
})
export class ElegirProductos implements OnInit {
  readonly lista = input.required<ListaCompra>();
  /** Solo los productos de este comercio ('' = todos). */
  readonly comercioId = input('');
  readonly cerrar = output<void>();

  protected readonly store = inject(DatosStore);
  protected readonly ninguna = NINGUNA;
  /** Texto para filtrar los productos por su nombre. */
  protected readonly filtro = signal('');
  protected readonly categoria = signal('');
  protected readonly subcategoria = signal('');
  protected readonly ordenes = ORDENES_PRODUCTOS;
  /** Orden de los productos: por nombre o por un precio de referencia, de menor a mayor. */
  protected readonly orden = signal<OrdenProductos>(ultima.orden);

  protected readonly subcategorias = computed(
    () => this.store.categoria(this.categoria())?.subcategorias ?? [],
  );
  /** Los productos entre los que se elige: todos o los del comercio. */
  protected readonly base = computed(() => {
    const c = this.comercioId();
    return c ? this.store.productos().filter((p) => p.comercioId === c) : this.store.productos();
  });
  /** Número de productos (de la base) de cada categoría y subcategoría. */
  private readonly conteo = computed(() => {
    const n = new Map<string, number>();
    for (const p of this.base()) {
      for (const id of [p.categoriaId, p.subcategoriaId]) if (id) n.set(id, (n.get(id) ?? 0) + 1);
    }
    return n;
  });
  protected readonly sinCategoria = computed(
    () => this.base().filter((p) => !p.categoriaId).length,
  );
  /** Productos de la categoría elegida que no tienen subcategoría. */
  protected readonly sinSubcategoria = computed(
    () => this.base().filter((p) => p.categoriaId === this.categoria() && !p.subcategoriaId).length,
  );

  protected readonly opcionesCategoria = computed<OpcionSelector[]>(() => {
    const opciones: OpcionSelector[] = this.store.categorias().map((c) => ({
      valor: c.id,
      texto: `${c.nombre} (${this.cuantos(c.id)})`,
      deshabilitada: !this.cuantos(c.id),
    }));
    if (this.sinCategoria()) {
      opciones.push({ valor: NINGUNA, texto: `Sin categoría (${this.sinCategoria()})` });
    }
    return opciones;
  });

  protected readonly opcionesSubcategoria = computed<OpcionSelector[]>(() => {
    const opciones: OpcionSelector[] = this.subcategorias().map((s) => ({
      valor: s.id,
      texto: `${s.nombre} (${this.cuantos(s.id)})`,
      deshabilitada: !this.cuantos(s.id),
    }));
    if (this.sinSubcategoria()) {
      opciones.push({ valor: NINGUNA, texto: `Sin subcategoría (${this.sinSubcategoria()})` });
    }
    return opciones;
  });

  protected readonly opcionesOrden = computed<OpcionSelector[]>(() =>
    this.ordenes.map((o) => ({ valor: o.valor, texto: o.texto })),
  );

  /** Productos que ya están en la lista (al día: se añaden desde aquí). */
  private readonly enLista = computed(
    () => new Set(this.store.lista(this.lista().id)?.elementos.map((e) => e.productoId) ?? []),
  );

  /** Cuántos productos de la subcategoría elegida están ya en la lista. */
  protected readonly seleccionados = computed(
    () => this.delGrupo()?.filter((p) => this.enLista().has(p.id)).length ?? 0,
  );

  /** Los que se muestran: los que faltan en la lista y cumplen el filtro. */
  protected readonly visibles = computed(() => {
    const t = normalizar(this.filtro());
    return (this.delGrupo() ?? []).filter(
      (p) => !this.enLista().has(p.id) && (!t || normalizar(p.nombre).includes(t)),
    );
  });

  /** Todos los productos de la subcategoría elegida, ordenados (null mientras falte elegir). */
  protected readonly delGrupo = computed(() => {
    const c = this.categoria();
    const s = this.subcategoria();
    if (c === NINGUNA)
      return ordenarProductos(
        this.base().filter((p) => !p.categoriaId),
        this.orden(),
        this.lista().fecha,
      );
    if (!c || !s) return null;
    const productos = this.base().filter(
      (p) => p.categoriaId === c && (s === NINGUNA ? !p.subcategoriaId : p.subcategoriaId === s),
    );
    return ordenarProductos(productos, this.orden(), this.lista().fecha);
  });

  constructor() {
    // Se recuerda la elección para la próxima vez que se abra la ventana.
    effect(() => {
      ultima = {
        categoria: this.categoria(),
        subcategoria: this.subcategoria(),
        orden: this.orden(),
      };
    });
  }

  ngOnInit(): void {
    // Se retoma la última elección si sigue existiendo.
    if (ultima.categoria === NINGUNA || this.store.categoria(ultima.categoria)) {
      this.elegirCategoria(ultima.categoria);
      if (
        ultima.subcategoria === NINGUNA ||
        this.store.subcategoria(ultima.categoria, ultima.subcategoria)
      ) {
        this.subcategoria.set(ultima.subcategoria);
      }
    }
  }

  /** «8 ud · 0,5 kg · Mercadona» */
  protected detalle(p: Producto): string {
    return [describirFormato(p), this.store.comercio(p.comercioId)?.nombre ?? '']
      .filter((t) => t)
      .join(' · ');
  }

  /**
   * El precio de referencia que se muestra junto al precio: el del orden elegido (o «sin peso»…); por
   * nombre, el primero que haya.
   */
  protected referencia(p: Producto): string {
    const r = preciosReferencia(p, this.lista().fecha);
    switch (this.orden()) {
      case 'unidad':
        return r.unidad != null ? `${formatearEuros(r.unidad)}/ud` : 'sin cantidad';
      case 'kilo':
        return r.kilo != null ? `${formatearEuros(r.kilo)}/kg` : 'sin peso';
      case 'litro':
        return r.litro != null ? `${formatearEuros(r.litro)}/l` : 'sin volumen';
      default:
        if (r.unidad != null) return `${formatearEuros(r.unidad)}/ud`;
        if (r.kilo != null) return `${formatearEuros(r.kilo)}/kg`;
        return r.litro != null ? `${formatearEuros(r.litro)}/l` : '';
    }
  }

  protected cuantos(id: string): number {
    return this.conteo().get(id) ?? 0;
  }

  /**
   * Al cambiar de categoría se vacía la subcategoría; si solo hay una opción con productos (p. ej. una
   * categoría sin subcategorías), se elige sola.
   */
  protected elegirCategoria(id: string): void {
    this.categoria.set(id);
    const opciones = [
      ...this.subcategorias()
        .filter((s) => this.cuantos(s.id))
        .map((s) => s.id),
      ...(this.sinSubcategoria() ? [NINGUNA] : []),
    ];
    this.subcategoria.set(opciones.length === 1 ? opciones[0] : '');
  }

  /** Añade el producto a la lista y cierra la ventana. */
  protected anadir(p: Producto): void {
    this.store.anadirALista(this.lista().id, p.id);
    this.cerrar.emit();
  }
}
