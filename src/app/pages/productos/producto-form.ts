import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { DatosStore } from '../../core/datos.store';
import { DatosProducto, Producto, UNIDADES_PESO, UNIDADES_VOLUMEN } from '../../core/modelos';
import { aCentimos, aEuros, hoyIso, normalizar, preciosReferencia } from '../../core/utilidades';
import { EurosPipe } from '../../shared/formato.pipes';
import { CampoMedida } from '../../shared/campo-medida';
import { Modal } from '../../shared/modal';
import { SelectorConAlta } from '../../shared/selector-con-alta';

/** Hace falta al menos la cantidad, el peso o el volumen (para el precio de referencia). */
const algunaMedida = (g: AbstractControl): ValidationErrors | null =>
  ['cantidad', 'peso', 'volumen'].some((c) => Number(g.get(c)?.value) > 0) ? null : { sinMedida: true };

/** Número opcional y mayor que 0. */
const positivoOpcional = (c: AbstractControl): ValidationErrors | null =>
  c.value == null || c.value === '' || c.value > 0 ? null : { positivo: true };

/**
 * Formulario modal para crear o editar un producto. Se crea dentro de un comercio (`inicial.comercioId`);
 * si no se indica (p. ej. desde una lista de la compra), se elige en el formulario, con alta rápida de
 * comercios. Al editarlo se puede pasar a otro comercio.
 */
@Component({
  selector: 'app-producto-form',
  imports: [Modal, ReactiveFormsModule, EurosPipe, CampoMedida, SelectorConAlta],
  template: `
    <app-modal [titulo]="titulo()" (cerrar)="cerrar.emit()">
      <form [formGroup]="form" (ngSubmit)="guardar()" novalidate>
        <div class="modal-contenido">
          <label class="campo">
            <span>Nombre</span>
            <input formControlName="nombre" maxlength="80" autofocus placeholder="Ej.: Croquetas de jamón" />
            @if (enviado() && form.controls.nombre.invalid) {
              <small class="error">El nombre es obligatorio.</small>
            }
          </label>

          <div class="fila-campos" [class.una-columna]="!producto() && !elegirComercio()">
            <label class="campo">
              <span>Precio (€)</span>
              <input type="number" min="0" step="0.01" inputmode="decimal" formControlName="precio"
                     placeholder="Precio del producto completo" />
              @if (enviado() && form.controls.precio.invalid) {
                <small class="error">Indica el precio (mayor que 0).</small>
              }
            </label>
            @if (producto()) {
              <label class="campo">
                <span>Comercio</span>
                <select formControlName="comercioId">
                  @for (c of store.comercios(); track c.id) {
                    <option [ngValue]="c.id">{{ c.nombre }}</option>
                  }
                </select>
              </label>
            } @else if (elegirComercio()) {
              <div class="campo">
                <span>Comercio</span>
                <app-selector-con-alta etiqueta="Comercio" vacio="— Elige un comercio —" [control]="form.controls.comercioId"
                                       [opciones]="store.comercios()" (crear)="crearComercio($event)" />
                @if (enviado() && form.controls.comercioId.invalid) {
                  <small class="error">Elige el comercio (o créalo con +).</small>
                }
              </div>
            }
          </div>

          <!-- Cantidad, peso y volumen, cada uno con su precio de referencia debajo. -->
          <div class="fila-medidas">
            <label class="campo">
              <span>Cantidad <em>(opcional)</em></span>
              <input type="number" min="1" step="1" inputmode="numeric" class="sin-flechas" formControlName="cantidad"
                     placeholder="Unidades" />
              @if (enviado() && form.controls.cantidad.invalid) {
                <small class="error">Un entero, 1 o más.</small>
              } @else if (referencias().unidad != null) {
                <small class="ayuda">{{ referencias().unidad | euros }}/ud</small>
              }
            </label>
            <div class="campo">
              <span>Peso <em>(opcional)</em></span>
              <app-campo-medida etiqueta="Peso" [valor]="form.controls.peso" [unidad]="form.controls.unidadPeso"
                                [unidades]="unidadesPeso" [invalido]="enviado() && form.controls.peso.invalid" />
              @if (enviado() && form.controls.peso.invalid) {
                <small class="error">Mayor que 0.</small>
              } @else if (referencias().kilo != null) {
                <small class="ayuda">{{ referencias().kilo | euros }}/kg</small>
              }
            </div>
            <div class="campo">
              <span>Volumen <em>(opcional)</em></span>
              <app-campo-medida etiqueta="Volumen" [valor]="form.controls.volumen" [unidad]="form.controls.unidadVolumen"
                                [unidades]="unidadesVolumen" [invalido]="enviado() && form.controls.volumen.invalid" />
              @if (enviado() && form.controls.volumen.invalid) {
                <small class="error">Mayor que 0.</small>
              } @else if (referencias().litro != null) {
                <small class="ayuda">{{ referencias().litro | euros }}/l</small>
              }
            </div>
          </div>
          @if (enviado() && form.hasError('sinMedida')) {
            <small class="error error-medidas">Indica al menos la cantidad, el peso o el volumen.</small>
          } @else {
            <small class="ayuda error-medidas">Al menos uno de los tres, para comparar precios (por unidad, kilo o litro).</small>
          }

          <div class="fila-campos">
            <div class="campo">
              <span>Categoría <em>(opcional)</em></span>
              <app-selector-con-alta etiqueta="Categoría" vacio="— Sin categoría —" [control]="form.controls.categoriaId"
                                     [opciones]="store.categorias()" (crear)="crearCategoria($event)" />
            </div>
            <div class="campo">
              <span>Subcategoría <em>(opcional)</em></span>
              <app-selector-con-alta etiqueta="Subcategoría" vacio="— Sin subcategoría —"
                                     [control]="form.controls.subcategoriaId" [opciones]="subcategorias()"
                                     (crear)="crearSubcategoria($event)" />
              @if (!categoriaId()) {
                <small class="ayuda">Elige antes la categoría.</small>
              }
            </div>
          </div>

          <div class="fila-campos">
            <label class="campo">
              <span>Fecha de incorporación</span>
              <input type="date" formControlName="fechaIncorporacion" />
              @if (enviado() && form.controls.fechaIncorporacion.invalid) {
                <small class="error">Indica la fecha.</small>
              }
            </label>
            <label class="campo">
              <span>Fecha de caducidad <em>(opcional)</em></span>
              <input type="date" formControlName="fechaCaducidad" />
            </label>
          </div>
        </div>
        <footer class="modal-pie">
          <button type="button" class="btn" (click)="cerrar.emit()">Cancelar</button>
          <button type="submit" class="btn btn-primario">{{ producto() ? 'Guardar cambios' : 'Crear producto' }}</button>
        </footer>
      </form>
    </app-modal>
  `,
  styles: `
    .fila-campos.una-columna {
      grid-template-columns: 1fr;
    }

    .error-medidas {
      display: block;
      margin: -8px 0 14px;
    }

    .fila-medidas {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      align-items: start;
      gap: 12px;
    }

    @media (max-width: 420px) {
      .fila-medidas {
        grid-template-columns: 1fr 1fr;

        > :first-child {
          grid-column: 1 / -1;
        }
      }
    }
  `,
})
export class ProductoForm implements OnInit {
  /** Producto a editar; si no se indica, se crea uno nuevo. */
  readonly producto = input<Producto | null>(null);
  /** Valores al crear: el comercio en que se crea (si no, se elige en el formulario), el nombre… */
  readonly inicial = input<Partial<DatosProducto>>({});
  /** Crear una copia de `inicial` (el producto original): se puede cambiar de comercio. */
  readonly duplicar = input(false);
  /** Al crear, mostrar el comercio para elegirlo aunque `inicial` traiga uno (que queda propuesto). */
  readonly elegirComercioSiempre = input(false);
  readonly cerrar = output<void>();
  readonly guardado = output<Producto>();

  protected readonly store = inject(DatosStore);
  protected readonly unidadesPeso = UNIDADES_PESO;
  protected readonly unidadesVolumen = UNIDADES_VOLUMEN;
  protected readonly enviado = signal(false);

  protected readonly form = inject(FormBuilder).group({
    nombre: ['', [Validators.required, Validators.pattern(/\S/)]],
    comercioId: [null as string | null, Validators.required],
    categoriaId: [null as string | null],
    subcategoriaId: [{ value: null as string | null, disabled: true }],
    cantidad: [null as number | null, [Validators.min(1), Validators.pattern(/^\d+$/)]],
    precio: [null as number | null, [Validators.required, Validators.min(0.01)]],
    peso: [null as number | null, positivoOpcional],
    unidadPeso: ['kg' as Producto['unidadPeso']],
    volumen: [null as number | null, positivoOpcional],
    unidadVolumen: ['l' as Producto['unidadVolumen']],
    fechaIncorporacion: [hoyIso(), Validators.required],
    fechaCaducidad: [null as string | null],
  }, { validators: algunaMedida });

  /** Categoría elegida y sus subcategorías (la subcategoría solo se puede elegir con categoría). */
  protected readonly categoriaId = toSignal(this.form.controls.categoriaId.valueChanges, { initialValue: null });
  protected readonly subcategorias = computed(() => this.store.categoria(this.categoriaId())?.subcategorias ?? []);

  constructor() {
    this.form.controls.categoriaId.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => {
      const sub = this.form.controls.subcategoriaId;
      if (!this.store.subcategoria(id, sub.value)) sub.setValue(null);
      if (id) sub.enable();
      else sub.disable();
    });
  }

  private readonly valores = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  /** Precios por unidad, kilo y litro según lo escrito (null los que no se pueden calcular). */
  protected readonly referencias = computed(() => {
    this.valores();
    return preciosReferencia(this.datosDe(this.form.getRawValue()));
  });

  ngOnInit(): void {
    const p = this.producto();
    const d: Partial<DatosProducto> = p ?? this.inicial();
    this.form.patchValue({
      ...d,
      // Un precio 0 (productos de antes, sin precio) se deja vacío para que haya que escribirlo.
      precio: d.precio ? aEuros(d.precio) : null,
    });
  }

  /** Al crear sin comercio indicado (desde una lista), el comercio se elige en el formulario. */
  protected readonly elegirComercio = computed(
    () => !this.producto() && (this.duplicar() || this.elegirComercioSiempre() || !this.inicial().comercioId),
  );

  /** Crea el comercio (o elige el que ya se llama así) y lo deja elegido. */
  protected crearComercio(nombre: string): void {
    const existente = this.store.comercios().find((c) => normalizar(c.nombre) === normalizar(nombre));
    const c = existente ?? this.store.crearComercio({ nombre, direccion: '', notas: '' });
    this.form.controls.comercioId.setValue(c.id);
  }

  /** Crea la categoría (o elige la que ya se llama así) y la deja elegida. */
  protected crearCategoria(nombre: string): void {
    const c = this.store.buscarCategoria(nombre) ?? this.store.crearCategoria(nombre);
    this.form.controls.categoriaId.setValue(c.id);
  }

  /** Crea la subcategoría en la categoría elegida (o elige la que ya se llama así). */
  protected crearSubcategoria(nombre: string): void {
    const categoriaId = this.form.controls.categoriaId.value;
    if (!categoriaId) return;
    const s = this.store.buscarSubcategoria(categoriaId, nombre) ?? this.store.crearSubcategoria(categoriaId, nombre);
    this.form.controls.subcategoriaId.setValue(s.id);
  }

  /** «Nuevo producto en Mercadona» al crear. */
  protected titulo(): string {
    if (this.producto()) return 'Editar producto';
    if (this.duplicar()) return 'Duplicar producto';
    if (this.elegirComercio()) return 'Nuevo producto';
    const c = this.inicial().comercioId ? this.store.comercio(this.inicial().comercioId!) : null;
    return c ? `Nuevo producto en ${c.nombre}` : 'Nuevo producto';
  }

  protected guardar(): void {
    this.enviado.set(true);
    if (this.form.invalid) return;
    const datos = this.datosDe(this.form.getRawValue());
    const actual = this.producto();
    if (actual) {
      this.store.actualizarProducto(actual.id, datos);
      this.guardado.emit({ ...actual, ...datos });
    } else {
      this.guardado.emit(this.store.crearProducto(datos));
    }
  }

  private datosDe(v: ReturnType<typeof this.form.getRawValue>): DatosProducto {
    const numero = (x: number | null) => (x == null || (x as unknown) === '' ? null : Number(x));
    const precio = numero(v.precio);
    return {
      nombre: v.nombre ?? '',
      comercioId: v.comercioId ?? '',
      categoriaId: v.categoriaId ?? null,
      subcategoriaId: (v.categoriaId && v.subcategoriaId) || null,
      cantidad: numero(v.cantidad),
      precio: precio == null ? 0 : aCentimos(precio),
      peso: numero(v.peso),
      unidadPeso: v.unidadPeso ?? 'kg',
      volumen: numero(v.volumen),
      unidadVolumen: v.unidadVolumen ?? 'l',
      fechaIncorporacion: v.fechaIncorporacion || hoyIso(),
      fechaCaducidad: v.fechaCaducidad || null,
    };
  }
}
