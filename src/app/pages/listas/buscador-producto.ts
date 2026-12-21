import { Component, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { DatosStore } from '../../core/datos.store';
import { Producto } from '../../core/modelos';
import { describirFormato, normalizar } from '../../core/utilidades';
import { Precio } from '../../shared/precio';
import { Icono } from '../../shared/icono';

/** Máximo de sugerencias que se muestran. */
const MAXIMO = 8;

/**
 * Campo para buscar un producto por su nombre y elegirlo (ratón o teclado: ↑ ↓ Intro Esc). En la lista de
 * la compra, para añadirlo; en el catálogo (`catalogo`), lo escrito filtra también la tabla (`buscar`).
 */
@Component({
  selector: 'app-buscador-producto',
  imports: [Precio, Icono],
  template: `
    <div class="buscador" [class.abierto]="abierto()">
      <app-icono nombre="buscar" />
      <input autocomplete="off" #campo type="search" [placeholder]="placeholder()" [attr.aria-label]="placeholder()"
             role="combobox" aria-autocomplete="list" [attr.aria-expanded]="abierto()" aria-controls="sugerencias-producto"
             [value]="texto()" (input)="escribir(campo.value)" (focus)="abierto.set(true)" (click)="abierto.set(true)"
             (blur)="abierto.set(false)" (keydown)="tecla($event)" />
    </div>
    @if (abierto()) {
      <ul class="sugerencias" id="sugerencias-producto" role="listbox" (mousedown)="$event.preventDefault()">
        @for (p of sugerencias(); track p.id; let i = $index) {
          <li role="option" [class.activa]="i === activa()" [attr.aria-selected]="i === activa()"
              (mouseenter)="activa.set(i)" (click)="elegir(p)">
            <span class="sugerencia-nombre texto-cortado">{{ p.nombre }}</span>
            <span class="texto-suave detalle texto-cortado">
              {{ detalle(p) }}
            </span>
            <app-precio class="sugerencia-precio" [producto]="p" />
          </li>
        }
        @empty {
          <li class="sugerencia-vacia texto-suave">
            @if (!store.productos().length) {
              Aún no hay productos: créalos dentro de su comercio.
            } @else if (catalogo()) {
              @if (texto().trim()) {
                Ningún producto contiene «{{ texto().trim() }}».
              } @else {
                Ningún producto cumple los filtros.
              }
            } @else if (todosEnLista()) {
              Todos los productos {{ comercioId() ? 'de este comercio ' : '' }}ya están en la lista.
            } @else {
              Ningún producto que falte en la lista contiene «{{ texto().trim() }}».
            }
          </li>
        }
        @if (texto().trim()) {
          <li role="option" class="sugerencia-crear" [class.activa]="activa() === sugerencias().length"
              [attr.aria-selected]="activa() === sugerencias().length"
              (mouseenter)="activa.set(sugerencias().length)" (click)="crearProducto()">
            <app-icono nombre="nuevo" /> Crear el producto «{{ texto().trim() }}»
          </li>
        }
      </ul>
    }
  `,
  host: { class: 'buscador-producto' },
})
export class BuscadorProducto {
  /** Solo los productos de este comercio ('' = todos). */
  readonly comercioId = input('');
  /** Productos que ya están en la lista: no se proponen. */
  readonly enLista = input<Set<string>>(new Set());
  /** Productos entre los que buscar (si no, todos). */
  readonly productos = input<Producto[] | null>(null);
  /** En el catálogo de productos (no en una lista): cambian los textos. */
  readonly catalogo = input(false);
  readonly placeholder = input('Añadir producto: escribe su nombre');
  /** Lo escrito, a cada cambio. */
  readonly buscar = output<string>();
  readonly elegido = output<Producto>();
  /** Se pide crear un producto con el nombre escrito. */
  readonly crear = output<string>();

  protected readonly store = inject(DatosStore);
  private readonly campo = viewChild.required<ElementRef<HTMLInputElement>>('campo');
  protected readonly texto = signal('');
  protected readonly abierto = signal(false);
  protected readonly activa = signal(0);

  /** Coincidencias: primero las que empiezan por lo escrito. Sin texto, los primeros productos. */
  /** No queda ningún producto por añadir. */
  protected readonly todosEnLista = computed(() =>
    (this.productos() ?? this.store.productos()).every((p) => this.enLista().has(p.id) || (!!this.comercioId() && p.comercioId !== this.comercioId())),
  );

  protected readonly sugerencias = computed(() => {
    const t = normalizar(this.texto());
    const ya = this.enLista();
    const comercio = this.comercioId();
    const productos = (this.productos() ?? this.store.productos()).filter((p) => !ya.has(p.id) && (!comercio || p.comercioId === comercio));
    if (!t) return productos.slice(0, MAXIMO);
    const empiezan: Producto[] = [];
    const contienen: Producto[] = [];
    for (const p of productos) {
      const n = normalizar(p.nombre);
      if (n.startsWith(t)) empiezan.push(p);
      else if (n.includes(t)) contienen.push(p);
    }
    return [...empiezan, ...contienen].slice(0, MAXIMO);
  });

  /** «Paquete · 8 ud · Mercadona» */
  protected detalle(p: Producto): string {
    return [describirFormato(p), this.store.comercio(p.comercioId)?.nombre].filter(Boolean).join(' · ');
  }

  protected escribir(valor: string): void {
    this.texto.set(valor);
    this.buscar.emit(valor);
    this.activa.set(0);
    this.abierto.set(true);
  }

  protected tecla(e: KeyboardEvent): void {
    const total = this.sugerencias().length + (this.texto().trim() ? 1 : 0);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      this.abierto.set(true);
      if (total) this.activa.update((i) => (i + (e.key === 'ArrowDown' ? 1 : total - 1)) % total);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const p = this.sugerencias()[this.activa()];
      if (p) this.elegir(p);
      else if (this.texto().trim()) this.crearProducto();
    } else if (e.key === 'Escape' && this.abierto()) {
      e.stopPropagation();
      this.abierto.set(false);
    }
  }

  protected crearProducto(): void {
    const nombre = this.texto().trim();
    this.abierto.set(false);
    // El nombre pasa a la ficha del producto: el campo queda vacío para el siguiente.
    this.limpiar(false);
    if (nombre) this.crear.emit(nombre);
  }

  protected elegir(p: Producto): void {
    this.elegido.emit(p);
    this.limpiar();
  }

  /** Vacía el campo y lo deja listo para el siguiente producto (con el foco, si `enfocar`). */
  limpiar(enfocar = true): void {
    if (this.texto()) this.buscar.emit('');
    this.texto.set('');
    this.activa.set(0);
    // También en el campo, sin esperar al refresco: lo siguiente que se escriba empieza de cero. Antes se
    // quita el foco, para que el teclado del móvil termine la palabra que estaba escribiendo y no la
    // vuelva a poner en el campo.
    const campo = this.campo().nativeElement;
    campo.blur();
    campo.value = '';
    if (enfocar) campo.focus();
    // El foco vuelve a abrir el desplegable: se cierra hasta que se escriba otra vez.
    this.abierto.set(false);
  }
}
