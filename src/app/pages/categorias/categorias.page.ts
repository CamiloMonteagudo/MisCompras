import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DatosStore } from '../../core/datos.store';
import { Categoria, Subcategoria } from '../../core/modelos';
import { BotonVolver } from '../../shared/boton-volver';
import { DialogosService } from '../../shared/dialogos.service';
import { Icono } from '../../shared/icono';
import { Modal, idFormulario } from '../../shared/modal';

/** Lo que se está renombrando: una categoría o una subcategoría suya. */
interface Renombrando {
  categoria: Categoria;
  subcategoria: Subcategoria | null;
  nombre: string;
}

/** Categorías de productos con sus subcategorías: crearlas, renombrarlas y borrarlas. */
@Component({
  selector: 'app-categorias-page',
  imports: [FormsModule, RouterLink, BotonVolver, Icono, Modal],
  template: `
    <header class="pagina-cabecera">
      <div>
        <div class="cabecera-titulo">
          <app-boton-volver />
          <h1>Categorías</h1>
        </div>
        <p class="subtitulo">
          Clasifican los productos (Carnes › Pollo, Lácteos › Leche…). También se pueden crear desde la ficha de un producto.
        </p>
      </div>
    </header>

    <form autocomplete="off" class="alta-categoria" (ngSubmit)="crearCategoria()">
      <input autocomplete="off" name="nueva" [(ngModel)]="nueva" maxlength="40" placeholder="Nombre de la nueva categoría" aria-label="Nueva categoría" />
      <button type="submit" class="btn btn-primario"><app-icono nombre="nuevo" /> Crear categoría</button>
    </form>
    @if (error()) {
      <small class="error">{{ error() }}</small>
    }

    @for (c of store.categorias(); track c.id) {
      <section class="tarjeta categoria">
        <header class="categoria-cabecera">
          <h2>{{ c.nombre }}</h2>
          <a class="texto-suave enlace-suave" routerLink="/productos" [queryParams]="{ categoria: c.id }">{{ productos(c.id) }} producto(s)</a>
          <button type="button" class="btn-icono accion-editar" title="Renombrar" (click)="renombrar(c, null)">
            <app-icono nombre="editar" />
          </button>
          <button type="button" class="btn-icono peligro" title="Borrar categoría" (click)="borrarCategoria(c)">
            <app-icono nombre="borrar" />
          </button>
        </header>
        <div class="subcategorias">
          @for (s of c.subcategorias; track s.id) {
            <span class="ficha-subcategoria">
              <button type="button" class="ficha-nombre" title="Renombrar" (click)="renombrar(c, s)">{{ s.nombre }}</button>
              <span class="texto-suave">{{ productos(s.id) }}</span>
              <button type="button" class="ficha-quitar" [title]="'Borrar «' + s.nombre + '»'" (click)="borrarSubcategoria(c, s)">✕</button>
            </span>
          }
          <form autocomplete="off" class="alta-subcategoria" (ngSubmit)="crearSubcategoria(c, sub)">
            <input autocomplete="off" #sub maxlength="40" placeholder="+ Subcategoría" [attr.aria-label]="'Nueva subcategoría de ' + c.nombre" />
          </form>
        </div>
      </section>
    } @empty {
      <div class="vacio">
        <div class="vacio-icono"><app-icono nombre="lista" /></div>
        <h2>Aún no hay categorías</h2>
        <p>Crea categorías arriba y añádeles subcategorías. Después las asignas a cada producto.</p>
      </div>
    }

    @if (renombrando(); as r) {
      <app-modal
        [titulo]="r.subcategoria ? 'Renombrar subcategoría' : 'Renombrar categoría'"
        [formulario]="idFormulario"
        [cambios]="r.nombre.trim() !== (r.subcategoria ?? r.categoria).nombre"
        (cerrar)="renombrando.set(null)"
      >
        <form autocomplete="off" [id]="idFormulario" (ngSubmit)="guardarNombre(r)">
          <div class="modal-contenido">
            <label class="campo">
              <span>Nombre</span>
              <input autocomplete="off" name="nombre" [(ngModel)]="r.nombre" maxlength="40" autofocus />
              @if (errorNombre()) {
                <small class="error">{{ errorNombre() }}</small>
              }
            </label>
          </div>
        </form>
      </app-modal>
    }
  `,
})
export class CategoriasPage {
  protected readonly store = inject(DatosStore);
  private readonly dialogos = inject(DialogosService);
  protected nueva = '';
  protected readonly error = signal('');
  protected readonly renombrando = signal<Renombrando | null>(null);
  protected readonly errorNombre = signal('');
  protected readonly idFormulario = idFormulario('renombrar');

  protected productos(id: string): number {
    return this.store.productosPorCategoria().get(id) ?? 0;
  }

  protected crearCategoria(): void {
    const nombre = this.nueva.trim();
    if (!nombre) return this.error.set('Escribe un nombre.');
    if (this.store.buscarCategoria(nombre)) return this.error.set('Ya existe una categoría con ese nombre.');
    this.store.crearCategoria(nombre);
    this.nueva = '';
    this.error.set('');
  }

  protected crearSubcategoria(c: Categoria, campo: HTMLInputElement): void {
    const nombre = campo.value.trim();
    if (!nombre) return;
    if (this.store.buscarSubcategoria(c.id, nombre)) {
      this.dialogos.avisar(`«${c.nombre}» ya tiene la subcategoría «${nombre}».`, 'error');
      return;
    }
    this.store.crearSubcategoria(c.id, nombre);
    campo.value = '';
  }

  protected renombrar(categoria: Categoria, subcategoria: Subcategoria | null): void {
    this.errorNombre.set('');
    this.renombrando.set({ categoria, subcategoria, nombre: (subcategoria ?? categoria).nombre });
  }

  protected guardarNombre(r: Renombrando): void {
    const nombre = r.nombre.trim();
    if (!nombre) return this.errorNombre.set('Escribe un nombre.');
    if (r.subcategoria) {
      if (this.store.buscarSubcategoria(r.categoria.id, nombre, r.subcategoria.id)) {
        return this.errorNombre.set('Ya hay otra subcategoría con ese nombre.');
      }
      this.store.renombrarSubcategoria(r.categoria.id, r.subcategoria.id, nombre);
    } else {
      if (this.store.buscarCategoria(nombre, r.categoria.id)) return this.errorNombre.set('Ya hay otra categoría con ese nombre.');
      this.store.renombrarCategoria(r.categoria.id, nombre);
    }
    this.renombrando.set(null);
  }

  protected async borrarCategoria(c: Categoria): Promise<void> {
    const n = this.productos(c.id);
    const ok = await this.dialogos.confirmar({
      titulo: 'Borrar categoría',
      mensaje:
        `¿Seguro que quieres borrar «${c.nombre}»` +
        (c.subcategorias.length ? ` y sus ${c.subcategorias.length} subcategoría(s)?` : '?') +
        (n ? `\n\nSus ${n} producto(s) no se borran: quedan sin categoría.` : ''),
      aceptar: 'Borrar categoría',
      peligro: true,
    });
    if (ok) this.store.borrarCategoria(c.id);
  }

  protected async borrarSubcategoria(c: Categoria, s: Subcategoria): Promise<void> {
    const n = this.productos(s.id);
    const ok = await this.dialogos.confirmar({
      titulo: 'Borrar subcategoría',
      mensaje:
        `¿Seguro que quieres borrar «${c.nombre} › ${s.nombre}»?` +
        (n ? `\n\nSus ${n} producto(s) no se borran: se quedan en «${c.nombre}» sin subcategoría.` : ''),
      aceptar: 'Borrar subcategoría',
      peligro: true,
    });
    if (ok) this.store.borrarSubcategoria(c.id, s.id);
  }
}
