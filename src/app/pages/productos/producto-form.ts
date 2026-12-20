import { Component, ElementRef, Injector, OnInit, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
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
  FormaPrecio,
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
import { Icono } from '../../shared/icono';
import { Modal, idFormulario } from '../../shared/modal';
import { SelectorConAlta } from '../../shared/selector-con-alta';
import { SelectorCategoria } from '../../shared/selector-categoria';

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
  imports: [Modal, ReactiveFormsModule, SelectorConAlta, SelectorCategoria, Icono],
  template: `
    <app-modal
      [titulo]="titulo()"
      [formulario]="idFormulario"
      [textoGuardar]="producto() ? 'Guardar cambios' : 'Crear producto'"
      [cambios]="form.dirty"
      (cerrar)="cerrar.emit()"
    >
      <form autocomplete="off" [id]="idFormulario" [formGroup]="form" (ngSubmit)="guardar()" novalidate>
        <div class="modal-contenido">
          <label class="campo">
            <span>Nombre</span>
            <input autocomplete="off"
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
              <span>{{ textoPrecio() }}</span>
              <!-- Por precio: el del producto; por unidad, peso o volumen: el de una unidad, un kilo o un litro. -->
              <span class="medida campo-precio" [class.invalido]="enviado() && form.controls.precio.invalid">
                <input
                  autocomplete="off"
                  type="number"
                  min="0"
                  step="0.01"
                  inputmode="decimal"
                  class="sin-flechas"
                  formControlName="precio"
                  name="precio"
                  #campoPrecio
                />
                <span class="sufijo">€</span>
              </span>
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
                } @else if (comercioFijo()) {
                  <small class="ayuda">Ya se ha comprado en alguna lista: no se puede cambiar de comercio.</small>
                }
              </div>
            }
          </div>

          <!--
            Por precio: las tres medidas con su precio por unidad de medida (opcionales y enlazadas con el precio).
            Con la etiqueta de una marcada, solo esa, fija en 1 (1 ud, 1 Kg o 1 Lt) y de solo lectura.
          -->
          <div class="lineas-precio">
            @for (l of lineasVisibles(); track l.metodo) {
              @let fija = l.metodo === forma();
              <div class="linea-precio" [class.activa]="fija">
                <label class="campo">
                  <span>{{ l.textoMedida }}</span>
                  <!-- La medida y su unidad, en un mismo control (la unidad cambia al pulsarla). -->
                  <span class="medida">
                    <!-- La fija (1 ud, 1 Kg o 1 Lt) es un texto: no se puede escribir ni toma el foco. -->
                    @if (fija) {
                      <span class="valor-fijo" [attr.data-campo]="l.medida">1</span>
                    } @else {
                      <input autocomplete="off"
                        #campoMedida
                        type="number"
                        min="0"
                        [step]="l.metodo === 'unidad' ? 1 : 'any'"
                        [attr.inputmode]="l.metodo === 'unidad' ? 'numeric' : 'decimal'"
                        class="sin-flechas"
                        [formControlName]="l.medida"
                        [attr.name]="l.medida"
                      />
                    }
                    @if (l.unidad) {
                      <!-- Sin quitar el foco al campo de la medida (en el móvil no se cierra el teclado). -->
                      <button
                        type="button"
                        class="boton-unidad"
                        [disabled]="fija"
                        [title]="'Unidad: ' + l.unidad + '. Pulsa para cambiarla.'"
                        [attr.aria-label]="'Cambiar la unidad (ahora ' + l.unidad + ')'"
                        (mousedown)="$event.preventDefault()"
                        (click)="cambiarUnidad(l.metodo); enfocarMedida(l.metodo)"
                      >
                        {{ l.unidad }}
                      </button>
                    }
                  </span>
                </label>
                <label class="campo">
                  <span>{{ l.textoTarifa }}</span>
                  @if (fija) {
                    <span class="valor-fijo tarifa" [attr.data-campo]="l.tarifa">{{ textoFijo(l.tarifa) }}</span>
                  } @else {
                    <input autocomplete="off"
                      type="number"
                      min="0"
                      step="any"
                      inputmode="decimal"
                      class="sin-flechas tarifa"
                      [formControlName]="l.tarifa"
                      [attr.name]="l.tarifa"
                    />
                  }
                </label>
                <!-- Marcada: el precio es el de una unidad, un kilo o un litro (otra vez: por precio). -->
                <button
                  type="button"
                  class="boton-definir"
                  [class.marcado]="fija"
                  [attr.aria-pressed]="fija"
                  [title]="fija ? 'Volver a definir el precio del producto' : 'Definir el precio ' + l.textoForma"
                  [attr.aria-label]="'Precio ' + l.textoForma"
                  (click)="alternarForma(l.metodo)"
                >
                  <app-icono nombre="etiqueta" />
                </button>
              </div>
            }
          </div>
          @if (enviado() && errorPrecio()) {
            <small class="error error-medidas">{{ errorPrecio() }}</small>
          }

          <!-- Las dos en un solo campo, a todo el ancho. -->
          <div class="campo">
            <span>Categoría/Subcategoría <em>(opcional)</em></span>
            <app-selector-categoria
              [categoria]="form.controls.categoriaId"
              [subcategoria]="form.controls.subcategoriaId"
              (crearCategoria)="crearCategoria($event)"
              (crearSubcategoria)="crearSubcategoria($event)"
            />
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

    // Verde del par que define el precio (borde) y de su etiqueta.
    :host {
      --verde-precio: #dcf2e6;
      --verde-precio-borde: #8ccfab;
    }

    // El precio, con «€» detrás.
    .medida.campo-precio {
      input {
        font-size: 16px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }

      .sufijo {
        padding: 0 10px 0 2px;
        font-weight: 600;
        color: var(--primario-oscuro);
      }

      &.invalido {
        border-color: var(--negativo);
      }
    }

    .boton-unidad:disabled {
      cursor: default;
      opacity: 0.7;
    }

    // Medida y precio fijos de la forma del precio: texto con aspecto de campo, sin foco.
    .valor-fijo {
      display: block;
      line-height: normal;
      padding: 7px 10px;
      border: 1px solid #cfd5de;
      border-radius: 6px;
      background: #f3f5f8;
      color: var(--texto-suave);
      user-select: none;

      // Como los campos: 16 px en el móvil.
      @media (max-width: 699px) {
        font-size: 16px;
      }

      // Aunque esté vacío, la altura de una línea (como un campo).
      &::after {
        content: '\\200b';
      }
    }

    .medida .valor-fijo {
      flex: 1;
      min-width: 0;
      border: 0;
      background: transparent;
    }

    .boton-unidad {
      display: grid;
      place-items: center;
      border: 0;
      border-radius: 6px;
      color: var(--primario-oscuro);
      cursor: pointer;
    }

    // Etiqueta al final de cada par: marcada, el par define el precio.
    .boton-definir {
      display: grid;
      place-items: center;
      width: 38px;
      height: 38px;
      margin-bottom: 8px;
      padding: 0;
      border: 1px solid #cfd5de;
      border-radius: 6px;
      background: #fff;
      color: var(--texto-suave);
      cursor: pointer;

      &:hover {
        border-color: var(--verde-precio-borde);
        color: var(--primario-oscuro);
      }

      &.marcado {
        border: 2px solid var(--verde-precio-borde);
        background: var(--verde-precio);
        color: var(--primario-oscuro);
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
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
      align-items: end;
      column-gap: 12px;

      .campo {
        margin-bottom: 8px;
      }

      .campo > span:first-child {
        font-size: 13px;
      }

      // El par que define el precio: borde verde claro.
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
  private readonly injector = inject(Injector);
  private readonly campoPrecio = viewChild.required<ElementRef<HTMLInputElement>>('campoPrecio');

  protected readonly form = inject(FormBuilder).group(
    {
      nombre: ['', [Validators.required, Validators.pattern(/\S/)]],
      comercioId: [null as string | null, Validators.required],
      categoriaId: [null as string | null],
      subcategoriaId: [null as string | null],
      /** Precio en euros: el del producto o, según la forma, el de una unidad, un kilo o un litro. */
      precio: [null as number | null, [Validators.required, Validators.min(0.01)]],
      /** Forma de definir el precio. */
      forma: ['precio' as FormaPrecio],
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

  constructor() {
    const c = this.form.controls;
    // El precio y los seis datos están enlazados: al escribir uno se recalculan los demás.
    for (const campo of CAMPOS_PRECIO) {
      c[campo].valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.recalcular(campo));
    }
    c.precio.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.alEscribirPrecio());
  }

  private readonly valores = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  /** Forma de definir el precio. */
  protected readonly forma = computed(() => (this.valores().forma ?? 'precio') as FormaPrecio);

  /** «Precio», «Precio/Unidad», «Precio/Kilogramo» o «Precio/Litro». */
  protected readonly textoPrecio = computed(
    () => ({ precio: 'Precio', unidad: 'Precio/Unidad', peso: 'Precio/Kilogramo', volumen: 'Precio/Litro' })[this.forma()],
  );

  /** Por precio, las tres líneas; por unidad, peso o volumen, solo la suya. */
  protected readonly lineasVisibles = computed(() => {
    const forma = this.forma();
    return forma === 'precio' ? this.lineas() : this.lineas().filter((l) => l.metodo === forma);
  });

  /** Las tres líneas, con los textos según la unidad elegida. */
  protected readonly lineas = computed(() => {
    const v = this.valores();
    const peso = TEXTO_UNIDAD[v.unidadPeso ?? 'kg'];
    const volumen = TEXTO_UNIDAD[v.unidadVolumen ?? 'l'];
    return [
      { ...PARES.unidad, metodo: 'unidad' as const, textoTarifa: '€/Unidad', textoMedida: 'Unidades', unidad: null, textoForma: 'por unidad' },
      { ...PARES.peso, metodo: 'peso' as const, textoTarifa: '€/Kg', textoMedida: 'Peso', unidad: peso, textoForma: 'por kilo' },
      { ...PARES.volumen, metodo: 'volumen' as const, textoTarifa: '€/Lt', textoMedida: 'Volumen', unidad: volumen, textoForma: 'por litro' },
    ];
  });

  /** Lo que falta o sobra en los datos del precio (se enseña al guardar). */
  protected readonly errorPrecio = computed(() => {
    this.valores();
    const c = this.form.controls;
    if (numero(c.precio.value) == null) return 'Indica el precio.';
    if (c.precio.invalid) return 'El precio debe ser mayor que 0.';
    if (c.cantidad.invalid) return 'Las unidades deben ser un número entero, 1 o más.';
    if (CAMPOS_PRECIO.some((campo) => c[campo].invalid)) return 'Los precios y las medidas deben ser mayores que 0.';
    return null;
  });

  ngOnInit(): void {
    const p = this.producto();
    const d: Partial<DatosProducto> = p ?? this.inicial();
    // Producto nuevo: por precio y 1 unidad.
    const forma: FormaPrecio = d.forma ?? 'precio';
    // Sin emitir: los datos del precio ya son coherentes; las tarifas se calculan después.
    this.form.patchValue(
      {
        ...d,
        forma,
        cantidad: d.cantidad === undefined ? 1 : d.cantidad,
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
    if (forma !== 'precio') this.fijarMedida(forma);
    if (this.comercioFijo()) this.form.controls.comercioId.disable({ emitEvent: false });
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

  /** Valor de un campo del precio (null si está vacío). */
  private valor(campo: CampoPrecio | 'precio'): number | null {
    return numero(this.form.controls[campo].value);
  }

  /** Cambia un campo sin avisar (para no encadenar recálculos). */
  private poner(campo: CampoPrecio | 'precio', x: number | null): void {
    this.form.controls[campo].setValue(x, { emitEvent: false });
  }

  /** Método al que pertenece un campo. */
  private metodoDe(campo: CampoPrecio): MetodoPrecio {
    return METODOS_PRECIO.find((m) => PARES[m].tarifa === campo || PARES[m].medida === campo)!;
  }

  /** Por unidad, peso o volumen: su medida es 1 (ud, Kg o Lt) y su precio por unidad de medida, el precio. */
  private fijarMedida(metodo: MetodoPrecio): void {
    const c = this.form.controls;
    if (metodo === 'peso') c.unidadPeso.setValue('kg', { emitEvent: false });
    if (metodo === 'volumen') c.unidadVolumen.setValue('l', { emitEvent: false });
    this.poner(PARES[metodo].medida, 1);
    this.poner(PARES[metodo].tarifa, this.valor('precio'));
  }

  /**
   * Con un precio nuevo, ajusta los pares (salvo `excepto`, el que lo ha calculado):
   * - Unidades: con unidades se recalcula el precio por unidad; si no, con precio por unidad, las unidades.
   * - Peso y volumen: con precio por kilo (o litro) se recalcula la medida; si no, con medida, el precio
   *   por kilo (o litro).
   * - Un par vacío no cambia.
   */
  private propagarPrecio(excepto: MetodoPrecio | null): void {
    const precio = this.valor('precio');
    if (!precio || precio <= 0) return;
    for (const metodo of METODOS_PRECIO) {
      if (metodo === excepto) continue;
      const par = PARES[metodo];
      const t = this.valor(par.tarifa);
      const m = this.valor(par.medida);
      const primeroMedida = metodo === 'unidad';
      if (primeroMedida ? m != null : t == null && m != null) {
        this.poner(par.tarifa, this.tarifaDe(metodo, precio, m));
      } else if (t != null) {
        this.poner(par.medida, this.medidaDe(metodo, precio, t));
      }
    }
  }

  /** Precio escrito: por precio, se ajustan los pares; si no, es el de la medida fija (1 ud, 1 Kg o 1 Lt). */
  private alEscribirPrecio(): void {
    const forma = this.forma();
    if (forma === 'precio') this.propagarPrecio(null);
    else this.poner(PARES[forma].tarifa, this.valor('precio'));
  }

  /** Con precio, en un par la medida da su precio por unidad de medida y al revés. */
  private recalcular(origen: CampoPrecio): void {
    const metodo = this.metodoDe(origen);
    if (metodo === this.forma()) return;
    const precio = this.valor('precio');
    if (!precio || precio <= 0) return;
    const par = PARES[metodo];
    if (origen === par.tarifa) this.poner(par.medida, this.medidaDe(metodo, precio, this.valor(par.tarifa)));
    else this.poner(par.tarifa, this.tarifaDe(metodo, precio, this.valor(par.medida)));
  }

  /**
   * La etiqueta de una línea pasa a definir el precio por unidad, por kilo o por litro (el precio pasa a ser
   * su precio por unidad de medida, si lo tiene, y la medida, 1). Otra vez: de nuevo por precio, y se ajustan
   * los demás pares.
   */
  protected alternarForma(metodo: MetodoPrecio): void {
    const c = this.form.controls;
    if (c.forma.value === metodo) {
      c.forma.setValue('precio', { emitEvent: false });
      this.propagarPrecio(metodo);
    } else {
      const tarifa = this.valor(PARES[metodo].tarifa);
      if (tarifa != null && tarifa > 0) this.poner('precio', Math.round(tarifa * 100) / 100);
      c.forma.setValue(metodo, { emitEvent: false });
      this.fijarMedida(metodo);
    }
    this.form.updateValueAndValidity();
    c.forma.markAsDirty();
    this.form.markAsDirty();
    // El precio es lo siguiente que se escribe.
    const campo = this.campoPrecio().nativeElement;
    campo.focus();
    campo.select();
  }

  /** Valor de un campo fijo (de solo lectura) con coma decimal. */
  protected textoFijo(campo: CampoPrecio): string {
    const x = this.valor(campo);
    return x == null ? '' : String(x).replace('.', ',');
  }

  /** Devuelve el foco al campo de la medida tras cambiar su unidad. */
  protected enfocarMedida(metodo: MetodoPrecio): void {
    afterNextRender(
      () => {
        const campo = document.querySelector<HTMLInputElement>(`input[name="${PARES[metodo].medida}"]`);
        campo?.focus();
      },
      { injector: this.injector },
    );
  }

  /**
   * Cambia la unidad del peso o del volumen y convierte la cifra que haya (2,5 kg → 2500 g). El precio
   * por kilo o por litro y el precio no cambian.
   */
  protected cambiarUnidad(metodo: MetodoPrecio): void {
    const c = this.form.controls;
    const antes = this.factor(metodo);
    if (metodo === 'peso') c.unidadPeso.setValue(siguiente(UNIDADES_PESO, c.unidadPeso.value ?? 'kg'));
    else if (metodo === 'volumen') {
      c.unidadVolumen.setValue(siguiente(UNIDADES_VOLUMEN, c.unidadVolumen.value ?? 'l'));
    }
    const medida = PARES[metodo].medida;
    const m = this.valor(medida);
    if (m != null) this.poner(medida, Number(((m * antes) / this.factor(metodo)).toFixed(3)));
    this.form.updateValueAndValidity();
    this.form.markAsDirty();
  }

  /** Producto ya pagado en alguna lista: no se puede cambiar de comercio (mientras exista esa lista). */
  protected readonly comercioFijo = computed(() => {
    const p = this.producto();
    return !!p && this.store.productosPagados().has(p.id);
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

  /** Crea la subcategoría en su categoría (o elige la que ya se llama así) y deja elegidas las dos. */
  protected crearSubcategoria({ categoriaId, nombre }: { categoriaId: string; nombre: string }): void {
    const s =
      this.store.buscarSubcategoria(categoriaId, nombre) ??
      this.store.crearSubcategoria(categoriaId, nombre);
    const c = this.form.controls;
    c.categoriaId.setValue(categoriaId);
    c.subcategoriaId.setValue(s.id);
    c.categoriaId.markAsDirty();
    c.subcategoriaId.markAsDirty();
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
    const forma = (v.forma ?? 'precio') as FormaPrecio;
    // Por unidad, peso o volumen solo se guarda su medida (1 ud, 1 Kg o 1 Lt).
    const fija = forma !== 'precio';
    return {
      nombre: v.nombre ?? '',
      comercioId: v.comercioId ?? '',
      categoriaId: v.categoriaId ?? null,
      subcategoriaId: (v.categoriaId && v.subcategoriaId) || null,
      cantidad: fija ? (forma === 'unidad' ? 1 : null) : numero(v.cantidad),
      precio: precio == null ? 0 : aCentimos(precio),
      forma,
      peso: fija ? (forma === 'peso' ? 1 : null) : numero(v.peso),
      unidadPeso: forma === 'peso' ? 'kg' : (v.unidadPeso ?? 'kg'),
      volumen: fija ? (forma === 'volumen' ? 1 : null) : numero(v.volumen),
      unidadVolumen: forma === 'volumen' ? 'l' : (v.unidadVolumen ?? 'l'),
    };
  }
}
