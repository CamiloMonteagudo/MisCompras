import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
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
  METODOS_PRECIO,
  MetodoPrecio,
  Producto,
  UNIDADES_PESO,
  UNIDADES_VOLUMEN,
} from '../../core/modelos';
import {
  aCentimos,
  aEuros,
  normalizar,
  TEXTO_UNIDAD,
} from '../../core/utilidades';
import { EurosPipe } from '../../shared/formato.pipes';
import { Icono, NombreIcono } from '../../shared/icono';
import { Modal, idFormulario } from '../../shared/modal';
import { SelectorConAlta } from '../../shared/selector-con-alta';

/** Los seis datos del precio: tarifa y medida de cada método. */
type CampoPrecio =
  | 'precioUnidad'
  | 'cantidad'
  | 'precioPeso'
  | 'peso'
  | 'precioVolumen'
  | 'volumen';
const CAMPOS_PRECIO: CampoPrecio[] = ['precioUnidad', 'cantidad', 'precioPeso', 'peso', 'precioVolumen', 'volumen'];

/** Tarifa (precio por unidad, por kilo o por litro) y medida de cada método: tarifa × medida = precio. */
const PARES: Record<MetodoPrecio, { tarifa: CampoPrecio; medida: CampoPrecio }> = {
  unidad: { tarifa: 'precioUnidad', medida: 'cantidad' },
  peso: { tarifa: 'precioPeso', medida: 'peso' },
  volumen: { tarifa: 'precioVolumen', medida: 'volumen' },
};

/** Textos e icono de cada método («Precio por peso: el precio por kilo y el peso»). */
const METODOS: Record<MetodoPrecio, { texto: string; datos: string; icono: NombreIcono }> = {
  unidad: { texto: 'por unidad', datos: 'el precio por unidad y las unidades', icono: 'producto' },
  peso: { texto: 'por peso', datos: 'el precio por peso y el peso', icono: 'peso' },
  volumen: { texto: 'por volumen', datos: 'el precio por volumen y el volumen', icono: 'volumen' },
};

/** El elemento que sigue a `actual` en `lista` (tras el último, el primero). */
const siguiente = <T>(lista: T[], actual: T): T => lista[(lista.indexOf(actual) + 1) % lista.length];

/** Número de un campo o null si está vacío. */
const numero = (x: number | string | null | undefined): number | null =>
  x == null || x === '' ? null : Number(x);

/** Tarifa calculada, con más decimales cuanto más pequeña (0,0035 €/g; 3,50 €/kg). */
const redondearTarifa = (x: number): number => {
  const decimales = Math.min(6, Math.max(2, 2 - Math.floor(Math.log10(x))));
  return Number(x.toFixed(decimales));
};

/** Medida calculada: las unidades, enteras (1 o más); el peso y el volumen, con 3 decimales. */
const redondearMedida = (metodo: MetodoPrecio, x: number): number =>
  metodo === 'unidad' ? Math.max(1, Math.round(x)) : Number(x.toFixed(3));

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
  imports: [Modal, ReactiveFormsModule, EurosPipe, SelectorConAlta, Icono],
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
            <div class="campo">
              <span>Precio</span>
              <!-- Precio del producto: lo define el método activo (el icono cambia de método). -->
              <div class="etiqueta-precio" [class.invalido]="enviado() && form.controls.precio.invalid">
                <strong>{{ precioActual() != null ? (precioActual()! | euros) : '—' }}</strong>
                <button
                  type="button"
                  class="boton-metodo"
                  [title]="'Precio ' + metodoActual().texto + '. Pulsa para definirlo ' + siguienteMetodo().texto + '.'"
                  [attr.aria-label]="'Cambiar el método del precio (ahora ' + metodoActual().texto + ')'"
                  (click)="cambiarMetodo()"
                >
                  <app-icono [nombre]="metodoActual().icono" />
                </button>
              </div>
            </div>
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

          <!-- Las tres formas de definir el precio; la activa (borde verde) es la que lo fija. -->
          <div class="lineas-precio">
            @for (l of lineas(); track l.metodo) {
              <div class="linea-precio" [class.activa]="l.metodo === metodo()">
                <label class="campo">
                  <span>{{ l.textoMedida }}</span>
                  <!-- La medida y su unidad, en un mismo control (la unidad cambia al pulsarla). -->
                  <span class="medida">
                    <input
                      type="number"
                      min="0"
                      [step]="l.metodo === 'unidad' ? 1 : 'any'"
                      [attr.inputmode]="l.metodo === 'unidad' ? 'numeric' : 'decimal'"
                      class="sin-flechas"
                      [formControlName]="l.medida"
                      [attr.name]="l.medida"
                    />
                    @if (l.unidad) {
                      <button
                        type="button"
                        class="boton-unidad"
                        [title]="'Unidad: ' + l.unidad + '. Pulsa para cambiarla.'"
                        [attr.aria-label]="'Cambiar la unidad (ahora ' + l.unidad + ')'"
                        (click)="cambiarUnidad(l.metodo)"
                      >
                        {{ l.unidad }}
                      </button>
                    }
                  </span>
                </label>
                <label class="campo">
                  <span>{{ l.textoTarifa }}</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    inputmode="decimal"
                    class="sin-flechas tarifa"
                    [formControlName]="l.tarifa"
                    [attr.name]="l.tarifa"
                  />
                </label>
              </div>
            }
          </div>
          @if (enviado() && errorPrecio()) {
            <small class="error error-medidas">{{ errorPrecio() }}</small>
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

    // Verde del precio: fondo de la etiqueta y borde de la línea que lo define.
    :host {
      --verde-precio: #dcf2e6;
      --verde-precio-borde: #8ccfab;
    }

    .etiqueta-precio {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 36px;
      padding: 0 4px 0 12px;
      border-radius: 6px;
      background: var(--verde-precio);

      strong {
        flex: 1;
        font-size: 16px;
        font-variant-numeric: tabular-nums;
      }

      &.invalido {
        box-shadow: inset 0 0 0 1px var(--negativo);
      }
    }

    .boton-metodo,
    .boton-unidad {
      display: grid;
      place-items: center;
      height: 30px;
      border: 0;
      border-radius: 6px;
      color: var(--primario-oscuro);
      cursor: pointer;
    }

    .boton-metodo {
      width: 32px;
      background: none;

      &:hover {
        background: rgb(255 255 255 / 60%);
      }

      ::ng-deep svg {
        width: 20px;
        height: 20px;
      }
    }

    .lineas-precio {
      margin-bottom: 14px;
    }

    .linea-precio {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      align-items: end;
      column-gap: 12px;

      .campo {
        margin-bottom: 8px;
      }

      .campo > span:first-child {
        font-size: 13px;
      }

      // La línea activa: borde verde claro, como el fondo de la etiqueta del precio.
      &.activa {
        .medida,
        .tarifa {
          border: 2px solid var(--verde-precio-borde);
        }

        .tarifa {
          padding: 6px 9px;
        }

        .medida input {
          padding: 6px 9px;
        }
      }
    }

    // Medida y unidad en un solo control: un borde común, con el número y, a la derecha, la unidad.
    .medida {
      display: flex;
      align-items: center;
      border: 1px solid #cfd5de;
      border-radius: 6px;
      background: #fff;

      &:focus-within {
        border-color: var(--primario);
        box-shadow: 0 0 0 3px var(--primario-suave);
      }

      input {
        flex: 1;
        min-width: 0;
        border: 0;
        background: none;
        box-shadow: none;
      }
    }

    .boton-unidad {
      flex: none;
      height: 28px;
      min-width: 36px;
      margin-right: 3px;
      padding: 0 6px;
      background: var(--fondo);
      font-weight: 600;

      &:hover {
        background: var(--verde-precio);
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
  protected readonly enviado = signal(false);

  protected readonly form = inject(FormBuilder).group(
    {
      nombre: ['', [Validators.required, Validators.pattern(/\S/)]],
      comercioId: [null as string | null, Validators.required],
      categoriaId: [null as string | null],
      subcategoriaId: [{ value: null as string | null, disabled: true }],
      /** Precio del producto en euros: no se escribe, lo calcula el método activo. */
      precio: [null as number | null, [Validators.required, Validators.min(0.01)]],
      metodo: ['unidad' as MetodoPrecio],
      precioUnidad: [null as number | null, positivoOpcional],
      cantidad: [1 as number | null, [Validators.min(1), Validators.pattern(/^\d+$/)]],
      precioPeso: [null as number | null, positivoOpcional],
      peso: [null as number | null, positivoOpcional],
      unidadPeso: ['kg' as Producto['unidadPeso']],
      precioVolumen: [null as number | null, positivoOpcional],
      volumen: [null as number | null, positivoOpcional],
      unidadVolumen: ['l' as Producto['unidadVolumen']],
    },
  );

  /** Categoría elegida y sus subcategorías (la subcategoría solo se puede elegir con categoría). */
  protected readonly categoriaId = toSignal(this.form.controls.categoriaId.valueChanges, {
    initialValue: null,
  });
  protected readonly subcategorias = computed(
    () => this.store.categoria(this.categoriaId())?.subcategorias ?? [],
  );

  constructor() {
    const c = this.form.controls;
    // Los seis datos del precio están enlazados: al escribir uno se recalculan los demás.
    for (const campo of CAMPOS_PRECIO) {
      c[campo].valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.recalcular(campo));
    }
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

  /** Método activo: el que define el precio. */
  protected readonly metodo = computed(() => (this.valores().metodo ?? 'unidad') as MetodoPrecio);
  protected readonly metodoActual = computed(() => METODOS[this.metodo()]);
  protected readonly siguienteMetodo = computed(() => METODOS[siguiente(METODOS_PRECIO, this.metodo())]);

  /** Precio del producto en céntimos (null si el método activo aún no lo define). */
  protected readonly precioActual = computed(() => {
    const p = numero(this.valores().precio ?? null);
    return p == null ? null : aCentimos(p);
  });

  /** Las tres líneas, con los textos según la unidad elegida. */
  protected readonly lineas = computed(() => {
    const v = this.valores();
    const peso = TEXTO_UNIDAD[v.unidadPeso ?? 'kg'];
    const volumen = TEXTO_UNIDAD[v.unidadVolumen ?? 'l'];
    return [
      { ...PARES.unidad, metodo: 'unidad' as const, textoTarifa: '€/Unidad', textoMedida: 'Unidades', unidad: null },
      { ...PARES.peso, metodo: 'peso' as const, textoTarifa: '€/Kg', textoMedida: 'Peso', unidad: peso },
      { ...PARES.volumen, metodo: 'volumen' as const, textoTarifa: '€/Lt', textoMedida: 'Volumen', unidad: volumen },
    ];
  });

  /** Lo que falta o sobra en los datos del precio (se enseña al guardar). */
  protected readonly errorPrecio = computed(() => {
    this.valores();
    const c = this.form.controls;
    const par = PARES[this.metodo()];
    const m = METODOS[this.metodo()];
    if (numero(c[par.tarifa].value) == null || numero(c[par.medida].value) == null) {
      return `Indica ${m.datos} (definen el precio).`;
    }
    if (c.precio.invalid) return 'El precio debe ser mayor que 0.';
    if (c.cantidad.invalid) return 'Las unidades deben ser un número entero, 1 o más.';
    if (CAMPOS_PRECIO.some((campo) => c[campo].invalid)) return 'Los precios y las medidas deben ser mayores que 0.';
    return null;
  });

  ngOnInit(): void {
    const p = this.producto();
    const d: Partial<DatosProducto> = p ?? this.inicial();
    const metodo = d.metodoPrecio ?? 'unidad';
    // Sin emitir: los datos del precio ya son coherentes; las tarifas se calculan después.
    this.form.patchValue(
      {
        ...d,
        metodo,
        // Por defecto, 1 unidad (si el precio es por unidad).
        cantidad: d.cantidad ?? (metodo === 'unidad' ? 1 : null),
        // Un precio 0 (productos de antes, sin precio) se deja vacío para que haya que definirlo.
        precio: d.precio ? aEuros(d.precio) : null,
      },
      { emitEvent: false },
    );
    // Las tarifas no se guardan: salen del precio y de cada medida.
    const c = this.form.controls;
    const precio = numero(c.precio.value);
    for (const m of METODOS_PRECIO) {
      const medida = numero(c[PARES[m].medida].value);
      c[PARES[m].tarifa].setValue(this.tarifaDe(m, precio, medida), {
        emitEvent: false,
      });
    }
    this.form.updateValueAndValidity();
  }

  /**
   * Cuántas unidades de la tarifa hay en una de la medida: el precio por peso es siempre por kilo y el
   * de volumen, por litro, aunque el peso esté en gramos o el volumen en mililitros (0,001).
   */
  private factor(metodo: MetodoPrecio): number {
    const c = this.form.controls;
    if (metodo === 'peso') return c.unidadPeso.value === 'g' ? 0.001 : 1;
    if (metodo === 'volumen') return c.unidadVolumen.value === 'ml' ? 0.001 : 1;
    return 1;
  }

  /** Tarifa del método con ese precio y esa medida (null si falta alguno). */
  private tarifaDe(metodo: MetodoPrecio, precio: number | null, medida: number | null): number | null {
    return precio && medida ? redondearTarifa(precio / (medida * this.factor(metodo))) : null;
  }

  /** Medida del método con ese precio y esa tarifa (null si falta alguno). */
  private medidaDe(metodo: MetodoPrecio, precio: number | null, tarifa: number | null): number | null {
    return precio && tarifa ? redondearMedida(metodo, precio / (tarifa * this.factor(metodo))) : null;
  }

  /**
   * Recalcula los datos del precio tras cambiar `origen`:
   * - En el método activo, tarifa × medida da el precio.
   * - En los otros, con el precio, escribir la tarifa da la medida y escribir la medida da la tarifa.
   * - Si cambia el precio, en los otros se mantiene la medida y se recalcula la tarifa (o, si solo hay
   *   tarifa, la medida).
   */
  private recalcular(origen: CampoPrecio): void {
    const c = this.form.controls;
    const valor = (campo: CampoPrecio | 'precio') => numero(c[campo].value);
    const poner = (campo: CampoPrecio | 'precio', x: number | null) =>
      c[campo].setValue(x, { emitEvent: false });
    const metodoActivo = (c.metodo.value ?? 'unidad') as MetodoPrecio;
    const activo = PARES[metodoActivo];
    const enActivo = origen === activo.tarifa || origen === activo.medida;
    if (enActivo) {
      const t = valor(activo.tarifa);
      const m = valor(activo.medida);
      poner(
        'precio',
        t != null && m != null ? Math.round(t * m * this.factor(metodoActivo) * 100) / 100 : null,
      );
    }
    const precio = valor('precio');
    for (const metodo of METODOS_PRECIO) {
      const par = PARES[metodo];
      if (par === activo) continue;
      const t = valor(par.tarifa);
      const m = valor(par.medida);
      if (origen === par.tarifa) poner(par.medida, this.medidaDe(metodo, precio, t));
      else if (origen === par.medida) poner(par.tarifa, this.tarifaDe(metodo, precio, m));
      else if (enActivo) {
        if (m != null) poner(par.tarifa, this.tarifaDe(metodo, precio, m));
        else if (t != null) poner(par.medida, this.medidaDe(metodo, precio, t));
      }
    }
  }

  /** El icono de la etiqueta del precio pasa al método siguiente (el precio no cambia). */
  protected cambiarMetodo(): void {
    const c = this.form.controls.metodo;
    c.setValue(siguiente(METODOS_PRECIO, this.metodo()));
    c.markAsDirty();
  }

  /**
   * Cambia la unidad del peso o del volumen. La cifra de la medida se queda (ahora en la otra unidad) y
   * el precio tampoco cambia: se recalcula el precio por kilo o por litro.
   */
  protected cambiarUnidad(metodo: MetodoPrecio): void {
    const c = this.form.controls;
    if (metodo === 'peso') c.unidadPeso.setValue(siguiente(UNIDADES_PESO, c.unidadPeso.value ?? 'kg'));
    else if (metodo === 'volumen') {
      c.unidadVolumen.setValue(siguiente(UNIDADES_VOLUMEN, c.unidadVolumen.value ?? 'l'));
    }
    const par = PARES[metodo];
    const precio = numero(c.precio.value);
    const t = numero(c[par.tarifa].value);
    const m = numero(c[par.medida].value);
    const sinEmitir = { emitEvent: false };
    if (m != null) c[par.tarifa].setValue(this.tarifaDe(metodo, precio, m), sinEmitir);
    else if (t != null && metodo !== this.metodo()) {
      c[par.medida].setValue(this.medidaDe(metodo, precio, t), sinEmitir);
    }
    this.form.updateValueAndValidity();
    this.form.markAsDirty();
  }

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
    if (this.form.invalid || this.errorPrecio()) return;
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
    const precio = numero(v.precio);
    return {
      nombre: v.nombre ?? '',
      comercioId: v.comercioId ?? '',
      categoriaId: v.categoriaId ?? null,
      subcategoriaId: (v.categoriaId && v.subcategoriaId) || null,
      cantidad: numero(v.cantidad),
      precio: precio == null ? 0 : aCentimos(precio),
      metodoPrecio: (v.metodo ?? 'unidad') as MetodoPrecio,
      peso: numero(v.peso),
      unidadPeso: v.unidadPeso ?? 'kg',
      volumen: numero(v.volumen),
      unidadVolumen: v.unidadVolumen ?? 'l',
    };
  }
}
