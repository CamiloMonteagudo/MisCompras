import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { merge } from 'rxjs';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { DatosStore } from '../../core/datos.store';
import {
  DatosProducto,
  Descuentos,
  Producto,
  UNIDADES_PESO,
  UNIDADES_VOLUMEN,
} from '../../core/modelos';
import {
  aCentimos,
  aEuros,
  descuentosValidos,
  hoyIso,
  normalizar,
  precioFinal,
  precioSinDescuento,
  preciosReferencia,
  unidadesDescuento,
} from '../../core/utilidades';
import { EurosPipe } from '../../shared/formato.pipes';
import { CampoMedida } from '../../shared/campo-medida';
import { Icono } from '../../shared/icono';
import { Modal, idFormulario } from '../../shared/modal';
import { SelectorConAlta } from '../../shared/selector-con-alta';

/** Hace falta al menos la cantidad, el peso o el volumen (para el precio de referencia). */
const algunaMedida = (g: AbstractControl): ValidationErrors | null =>
  ['cantidad', 'peso', 'volumen'].some((c) => Number(g.get(c)?.value) > 0)
    ? null
    : { sinMedida: true };

/** Descuentos activos: valores en rango y, en el lote, más unidades que se llevan que se pagan. */
const descuentosCorrectos = (g: AbstractControl): ValidationErrors | null => {
  const v = (c: string) => g.get(c)?.value;
  const vacio = (x: unknown) => x == null || x === '';
  if (v('dtoPorcentajeActivo') && (vacio(v('dtoPorcentaje')) || g.get('dtoPorcentaje')?.invalid)) {
    return { descuentos: 'El descuento debe estar entre 0 y 100 %.' };
  }
  if (v('dtoSegundaActivo') && (vacio(v('dtoSegunda')) || g.get('dtoSegunda')?.invalid)) {
    return { descuentos: 'La segunda unidad debe estar entre 0 y 99 %.' };
  }
  const lleva = v('dtoLoteLleva');
  const paga = v('dtoLotePaga');
  if (
    v('dtoLoteActivo') &&
    (g.get('dtoLoteLleva')?.invalid ||
      g.get('dtoLotePaga')?.invalid ||
      vacio(lleva) ||
      vacio(paga) ||
      Number(lleva) <= Number(paga))
  ) {
    return {
      descuentos:
        'En «Precio de… por…», las unidades que te llevas deben ser más que las que pagas (p. ej. 3 por 2).',
    };
  }
  return null;
};

/**
 * Periodo del descuento: si hay caducidad, debe ser posterior a la incorporación (sin incorporación,
 * a hoy, que es la que se guardará).
 */
const fechasOrdenadas = (g: AbstractControl): ValidationErrors | null => {
  const desde = g.get('fechaIncorporacion')?.value as string | null;
  const hasta = g.get('fechaCaducidad')?.value as string | null;
  if (!hasta || hasta > (desde || hoyIso())) return null;
  return {
    fechas: desde
      ? 'La caducidad debe ser posterior a la incorporación.'
      : 'La caducidad debe ser posterior a hoy (sin incorporación se toma la fecha de hoy).',
  };
};

/** Valores que traen los descuentos (desactivados) en un producto que no los tiene. */
const DESCUENTO_POR_DEFECTO = { segunda: 50, lote: { lleva: 3, paga: 2 } };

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
  imports: [Modal, ReactiveFormsModule, EurosPipe, CampoMedida, SelectorConAlta, Icono],
  template: `
    <app-modal
      [titulo]="titulo()"
      [formulario]="idFormulario"
      [textoGuardar]="producto() ? 'Guardar cambios' : 'Crear producto'"
      [cambios]="form.dirty"
      (cerrar)="cerrar.emit()"
    >
      <form [id]="idFormulario" [formGroup]="form" (ngSubmit)="guardar()" novalidate>
        <div class="modal-contenido">
          <label class="campo">
            <span>Nombre</span>
            <input
              formControlName="nombre"
              maxlength="80"
              autofocus
              placeholder="Ej.: Croquetas de jamón"
            />
            @if (enviado() && form.controls.nombre.invalid) {
              <small class="error">El nombre es obligatorio.</small>
            }
          </label>

          <div class="fila-campos" [class.una-columna]="!producto() && !elegirComercio()">
            <label class="campo">
              <span>Precio (€)</span>
              <input
                type="number"
                min="0"
                step="0.01"
                inputmode="decimal"
                formControlName="precio"
                placeholder="Precio del producto completo"
              />
              @if (enviado() && form.controls.precio.invalid) {
                <small class="error">Indica el precio (mayor que 0).</small>
              }
            </label>
            @if (producto() || elegirComercio()) {
              <div class="campo">
                <span>Comercio</span>
                <!-- Obligatorio: sin fila en blanco. -->
                <app-selector-con-alta
                  etiqueta="Comercio"
                  [masculino]="true"
                  vacio="Sin comercio"
                  [permitirVacio]="false"
                  [control]="form.controls.comercioId"
                  [opciones]="store.comercios()"
                  (crear)="crearComercio($event)"
                />
                @if (enviado() && form.controls.comercioId.invalid) {
                  <small class="error">Elige el comercio (o créalo con «Nuevo comercio…»).</small>
                }
              </div>
            }
          </div>

          <!-- Cantidad, peso y volumen, cada uno con su precio de referencia debajo. -->
          <div class="fila-medidas">
            <label class="campo">
              <span>Cantidad <em>(opcional)</em></span>
              <input
                type="number"
                min="1"
                step="1"
                inputmode="numeric"
                class="sin-flechas"
                formControlName="cantidad"
                placeholder="Unidades"
              />
              @if (enviado() && form.controls.cantidad.invalid) {
                <small class="error">Un entero, 1 o más.</small>
              } @else if (form.controls.cantidad.disabled) {
                <small class="ayuda"
                  >La del descuento{{
                    referencias().unidad != null
                      ? ' · ' + (referencias().unidad! | euros) + '/ud'
                      : ''
                  }}</small
                >
              } @else if (referencias().unidad != null) {
                <small class="ayuda">{{ referencias().unidad | euros }}/ud</small>
              }
            </label>
            <div class="campo">
              <span>Peso <em>(opcional)</em></span>
              <app-campo-medida
                etiqueta="Peso"
                [valor]="form.controls.peso"
                [unidad]="form.controls.unidadPeso"
                [unidades]="unidadesPeso"
                [invalido]="enviado() && form.controls.peso.invalid"
              />
              @if (enviado() && form.controls.peso.invalid) {
                <small class="error">Mayor que 0.</small>
              } @else if (referencias().kilo != null) {
                <small class="ayuda">{{ referencias().kilo | euros }}/kg</small>
              }
            </div>
            <div class="campo">
              <span>Volumen <em>(opcional)</em></span>
              <app-campo-medida
                etiqueta="Volumen"
                [valor]="form.controls.volumen"
                [unidad]="form.controls.unidadVolumen"
                [unidades]="unidadesVolumen"
                [invalido]="enviado() && form.controls.volumen.invalid"
              />
              @if (enviado() && form.controls.volumen.invalid) {
                <small class="error">Mayor que 0.</small>
              } @else if (referencias().litro != null) {
                <small class="ayuda">{{ referencias().litro | euros }}/l</small>
              }
            </div>
          </div>
          @if (enviado() && form.hasError('sinMedida')) {
            <small class="error error-medidas"
              >Indica al menos la cantidad, el peso o el volumen.</small
            >
          }

          <div class="fila-campos">
            <div class="campo">
              <span>Categoría <em>(opcional)</em></span>
              <app-selector-con-alta
                etiqueta="Categoría"
                vacio="— Sin categoría —"
                [control]="form.controls.categoriaId"
                [opciones]="store.categorias()"
                (crear)="crearCategoria($event)"
              />
            </div>
            <div class="campo">
              <span>Subcategoría <em>(opcional)</em></span>
              <app-selector-con-alta
                etiqueta="Subcategoría"
                vacio="— Sin subcategoría —"
                [control]="form.controls.subcategoriaId"
                [opciones]="subcategorias()"
                (crear)="crearSubcategoria($event)"
              />
            </div>
          </div>

          <!-- Descuentos: plegados por defecto; se pueden combinar los tres. -->
          <details
            class="seccion-descuentos"
            [open]="descuentosAbiertos()"
            (toggle)="descuentosAbiertos.set($any($event.target).open)"
          >
            <summary>
              <app-icono nombre="desplegar" class="plegar" [class.abierto]="descuentosAbiertos()" />
              <span>Descuentos</span>
              <span class="resumen-descuento">
                Descuento:
                <strong [class.ahorro]="resumenDescuento().ahorro">{{
                  resumenDescuento().ahorro | euros
                }}</strong>
                · Precio: <strong>{{ resumenDescuento().precio | euros }}</strong>
              </span>
            </summary>
            <div class="descuentos">
              <div class="descuento">
                <input
                  type="checkbox"
                  formControlName="dtoPorcentajeActivo"
                  aria-label="Aplicar descuento del porcentaje"
                />
                <span>Descuento del</span>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="any"
                  inputmode="decimal"
                  class="sin-flechas"
                  formControlName="dtoPorcentaje"
                  aria-label="Porcentaje de descuento"
                />
                <span>%</span>
              </div>
              <div class="descuento">
                <input
                  type="checkbox"
                  formControlName="dtoSegundaActivo"
                  aria-label="Aplicar descuento de la segunda unidad"
                />
                <span>Segunda unidad al</span>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="any"
                  inputmode="decimal"
                  class="sin-flechas"
                  formControlName="dtoSegunda"
                  aria-label="Porcentaje del precio de la segunda unidad"
                />
                <span>%</span>
              </div>
              <div class="descuento">
                <input
                  type="checkbox"
                  formControlName="dtoLoteActivo"
                  aria-label="Aplicar descuento por lote"
                />
                <span>Precio de</span>
                <input
                  type="number"
                  min="2"
                  step="1"
                  inputmode="numeric"
                  class="sin-flechas"
                  formControlName="dtoLoteLleva"
                  aria-label="Unidades que se llevan"
                />
                <span>por</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  inputmode="numeric"
                  class="sin-flechas"
                  formControlName="dtoLotePaga"
                  aria-label="Unidades que se pagan"
                />
                <span>unidades</span>
              </div>
              @if (form.hasError('descuentos')) {
                <small class="error">{{ form.getError('descuentos') }}</small>
              }
              <!-- Periodo de los descuentos: sin incorporación se guarda hoy; sin caducidad, no caduca. -->
              <div class="fila-campos fechas-descuento">
                <label class="campo">
                  <span>Incorporación</span>
                  <input type="date" formControlName="fechaIncorporacion" />
                </label>
                <label class="campo">
                  <span>Caducidad</span>
                  <input type="date" formControlName="fechaCaducidad" />
                </label>
              </div>
              @if (enviado() && form.hasError('fechas')) {
                <small class="error">{{ form.getError('fechas') }}</small>
              } @else {
                <small class="ayuda"
                  >El descuento solo se aplica a las compras hechas entre estas dos fechas
                  (incluidas). Sin incorporación, se toma la fecha de hoy.</small
                >
              }
            </div>
          </details>
        </div>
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

    .seccion-descuentos {
      margin: 0 0 14px;
      border-top: 1px solid var(--borde);
      border-bottom: 1px solid var(--borde);

      summary {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        padding: 9px 0;
        font-size: 13px;
        font-weight: 600;
        list-style: none;
        cursor: pointer;

        &::-webkit-details-marker {
          display: none;
        }
      }
    }

    .plegar {
      color: var(--texto-suave);
      transform: rotate(-90deg);
      transition: transform 0.15s;

      &.abierto {
        transform: none;
      }

      ::ng-deep svg {
        width: 16px;
        height: 16px;
      }
    }

    .resumen-descuento {
      margin-left: auto;
      font-weight: 400;
      color: var(--texto-suave);

      .ahorro {
        color: var(--negativo);
      }
    }

    .descuentos {
      display: grid;
      gap: 8px;
      padding: 4px 0 12px;
    }

    .descuento {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      font-size: 13px;

      input[type='number'] {
        width: 70px;
      }

      input[type='checkbox'] {
        width: 16px;
        height: 16px;
        margin: 0;
        accent-color: var(--primario);
      }
    }

    .fechas-descuento {
      margin-top: 6px;

      .campo {
        margin-bottom: 0;
      }

      span {
        font-size: 13px;
      }
    }

    .fila-medidas {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      align-items: start;
      // Solo separación entre columnas: entre filas ya separa el margen inferior de cada campo.
      column-gap: 12px;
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
  /** Id del formulario, para que el botón de guardar de la cabecera (fuera del form) lo envíe. */
  protected readonly idFormulario = idFormulario('producto');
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

  protected readonly form = inject(FormBuilder).group(
    {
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
      fechaIncorporacion: [null as string | null],
      fechaCaducidad: [null as string | null],
      dtoPorcentajeActivo: [false],
      dtoPorcentaje: [null as number | null, [Validators.min(0.01), Validators.max(100)]],
      dtoSegundaActivo: [false],
      dtoSegunda: [null as number | null, [Validators.min(0), Validators.max(99.99)]],
      dtoLoteActivo: [false],
      dtoLoteLleva: [null as number | null, [Validators.min(2), Validators.pattern(/^\d+$/)]],
      dtoLotePaga: [null as number | null, [Validators.min(1), Validators.pattern(/^\d+$/)]],
    },
    { validators: [algunaMedida, descuentosCorrectos, fechasOrdenadas] },
  );

  /** Sección de descuentos desplegada (por defecto, plegada). */
  protected readonly descuentosAbiertos = signal(false);
  /** Cantidad escrita a mano antes de que un descuento la fijara (se recupera al quitarlo). */
  private cantidadManual: number | null = null;

  /** Categoría elegida y sus subcategorías (la subcategoría solo se puede elegir con categoría). */
  protected readonly categoriaId = toSignal(this.form.controls.categoriaId.valueChanges, {
    initialValue: null,
  });
  protected readonly subcategorias = computed(
    () => this.store.categoria(this.categoriaId())?.subcategorias ?? [],
  );

  constructor() {
    // «2ª unidad» y «N por…» fijan la cantidad del producto (las unidades del descuento).
    const c = this.form.controls;
    merge(
      c.dtoSegundaActivo.valueChanges,
      c.dtoSegunda.valueChanges,
      c.dtoLoteActivo.valueChanges,
      c.dtoLoteLleva.valueChanges,
      c.dtoLotePaga.valueChanges,
    )
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.ajustarCantidad());
    // Escribir un valor activa su casilla; vaciarlo la desactiva.
    const casilla = (valor: AbstractControl, activo: AbstractControl, otro?: AbstractControl) =>
      valor.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => {
        const algo = v != null && v !== '';
        const otroVacio = !otro || otro.value == null || otro.value === '';
        if (algo && !activo.value) activo.setValue(true);
        if (!algo && otroVacio && activo.value) activo.setValue(false);
      });
    casilla(c.dtoPorcentaje, c.dtoPorcentajeActivo);
    casilla(c.dtoSegunda, c.dtoSegundaActivo);
    casilla(c.dtoLoteLleva, c.dtoLoteActivo, c.dtoLotePaga);
    casilla(c.dtoLotePaga, c.dtoLoteActivo, c.dtoLoteLleva);
    this.form.controls.categoriaId.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => {
      const sub = this.form.controls.subcategoriaId;
      if (!this.store.subcategoria(id, sub.value)) sub.setValue(null);
      if (id) sub.enable();
      else sub.disable();
    });
  }

  private readonly valores = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  /** Precios por unidad, kilo y litro según lo escrito (null los que no se pueden calcular). */
  protected readonly referencias = computed(() => {
    this.valores();
    return preciosReferencia(this.datosDe(this.form.getRawValue()), null);
  });

  ngOnInit(): void {
    const p = this.producto();
    const d: Partial<DatosProducto> = p ?? this.inicial();
    this.form.patchValue({
      ...d,
      // Un precio 0 (productos de antes, sin precio) se deja vacío para que haya que escribirlo.
      precio: d.precio ? aEuros(d.precio) : null,
    });
    // Los descuentos que no tiene quedan desactivados con sus valores por defecto ya puestos.
    const dto = d.descuentos;
    this.form.patchValue(
      {
        dtoPorcentajeActivo: dto?.porcentaje != null,
        dtoPorcentaje: dto?.porcentaje ?? null,
        dtoSegundaActivo: dto?.segunda != null,
        dtoSegunda: dto?.segunda ?? DESCUENTO_POR_DEFECTO.segunda,
        dtoLoteActivo: !!dto?.lote,
        dtoLoteLleva: dto?.lote?.lleva ?? DESCUENTO_POR_DEFECTO.lote.lleva,
        dtoLotePaga: dto?.lote?.paga ?? DESCUENTO_POR_DEFECTO.lote.paga,
      },
      { emitEvent: false },
    );
    this.form.updateValueAndValidity();
    this.ajustarCantidad();
  }

  /** Los descuentos activos (válidos) o null. */
  private descuentosDe(v: ReturnType<typeof this.form.getRawValue>): Descuentos | null {
    const numero = (x: number | null) => (x == null || (x as unknown) === '' ? null : Number(x));
    return descuentosValidos({
      porcentaje: v.dtoPorcentajeActivo ? numero(v.dtoPorcentaje) : null,
      segunda: v.dtoSegundaActivo ? numero(v.dtoSegunda) : null,
      lote: v.dtoLoteActivo ? { lleva: numero(v.dtoLoteLleva), paga: numero(v.dtoLotePaga) } : null,
    });
  }

  /** Fija la cantidad a las unidades que exige el descuento, o la libera (con la que se había escrito). */
  private ajustarCantidad(): void {
    const cantidad = this.form.controls.cantidad;
    const d = this.descuentosDe(this.form.getRawValue());
    const exigidas = d?.lote || d?.segunda != null ? unidadesDescuento(d) : null;
    if (exigidas != null) {
      if (cantidad.enabled) this.cantidadManual = cantidad.value;
      cantidad.setValue(exigidas, { emitEvent: false });
      cantidad.disable({ emitEvent: false });
    } else if (cantidad.disabled) {
      cantidad.enable({ emitEvent: false });
      cantidad.setValue(this.cantidadManual, { emitEvent: false });
    }
    this.form.updateValueAndValidity();
  }

  /** Cabecera de la sección: lo que se ahorra y el precio final (sin descuentos, ahorro 0). */
  protected readonly resumenDescuento = computed(() => {
    this.valores();
    const datos = this.datosDe(this.form.getRawValue());
    const precio = precioFinal(datos, null);
    return { precio, ahorro: precioSinDescuento(datos) - precio };
  });

  /** Al crear sin comercio indicado (desde una lista), el comercio se elige en el formulario. */
  protected readonly elegirComercio = computed(
    () =>
      !this.producto() &&
      (this.duplicar() || this.elegirComercioSiempre() || !this.inicial().comercioId),
  );

  /** Crea el comercio (o elige el que ya se llama así) y lo deja elegido. */
  protected crearComercio(nombre: string): void {
    const existente = this.store
      .comercios()
      .find((c) => normalizar(c.nombre) === normalizar(nombre));
    const c = existente ?? this.store.crearComercio({ nombre, direccion: '', notas: '' });
    this.form.controls.comercioId.setValue(c.id);
    this.form.controls.comercioId.markAsDirty();
  }

  /** Crea la categoría (o elige la que ya se llama así) y la deja elegida. */
  protected crearCategoria(nombre: string): void {
    const c = this.store.buscarCategoria(nombre) ?? this.store.crearCategoria(nombre);
    this.form.controls.categoriaId.setValue(c.id);
    this.form.controls.categoriaId.markAsDirty();
  }

  /** Crea la subcategoría en la categoría elegida (o elige la que ya se llama así). */
  protected crearSubcategoria(nombre: string): void {
    const categoriaId = this.form.controls.categoriaId.value;
    if (!categoriaId) return;
    const s =
      this.store.buscarSubcategoria(categoriaId, nombre) ??
      this.store.crearSubcategoria(categoriaId, nombre);
    this.form.controls.subcategoriaId.setValue(s.id);
    this.form.controls.subcategoriaId.markAsDirty();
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
    if (this.form.invalid) {
      // Si el error está en los descuentos o en sus fechas, se despliega la sección para verlo.
      if (this.form.hasError('descuentos') || this.form.hasError('fechas')) {
        this.descuentosAbiertos.set(true);
      }
      return;
    }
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
      descuentos: this.descuentosDe(v),
    };
  }
}
