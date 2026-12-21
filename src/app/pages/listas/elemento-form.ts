import { Component, OnInit, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ElementoDetallado } from '../../core/datos.store';
import { Descuentos, ElementoLista, Lote } from '../../core/modelos';
import { cantidadCompra, descuentosValidos, importeCompra, loteValido, SUFIJO_FORMA, TEXTO_UNIDAD } from '../../core/utilidades';
import { EurosPipe, formatearEuros } from '../../shared/formato.pipes';
import { Icono } from '../../shared/icono';
import { Modal, idFormulario } from '../../shared/modal';

/** Lo que se guarda de un producto de la lista: cuántos y con qué descuentos. */
export interface DatosElemento {
  unidades: number;
  lote: Lote | null;
  descuentos: Descuentos | null;
  /** Peso o volumen a comprar (por peso o por volumen; si no, null). */
  medida: number | null;
  unidadMedida: ElementoLista['unidadMedida'];
}

/** Valores que traen los descuentos (desactivados) cuando la compra no los tiene. */
const POR_DEFECTO = { segunda: 50, lleva: 3, paga: 2 };

const vacio = (x: unknown) => x == null || x === '';
const numero = (x: unknown): number | null => (vacio(x) ? null : Number(x));

/** Descuentos activos: valores en rango y, en el lote, más productos de los que se pagan. */
const descuentosCorrectos = (g: AbstractControl): ValidationErrors | null => {
  const v = (c: string) => g.get(c)?.value;
  if (v('dtoPorcentajeActivo') && (vacio(v('dtoPorcentaje')) || g.get('dtoPorcentaje')?.invalid)) {
    return { descuentos: 'El descuento debe estar entre 0 y 100 %.' };
  }
  if (v('dtoSegundaActivo') && (vacio(v('dtoSegunda')) || g.get('dtoSegunda')?.invalid)) {
    return { descuentos: 'La segunda unidad debe estar entre 0 y 99 %.' };
  }
  if (v('loteActivo') && !loteValido({ lleva: numero(v('lleva')), paga: numero(v('paga')) })) {
    return { descuentos: 'En «Precio de… x…» te llevas más de los que pagas (p. ej. 2 x 3).' };
  }
  return null;
};

/**
 * Ventana de un producto de la lista: editarlo o quitarlo, y la cantidad y los descuentos de esta
 * compra (porcentaje, 2ª unidad y lote «N por M»). Los cambios se guardan con ✓.
 */
@Component({
  selector: 'app-elemento-form',
  imports: [Modal, ReactiveFormsModule, EurosPipe, Icono],
  template: `
    <app-modal
      [titulo]="elemento().producto.nombre"
      [formulario]="pagado() ? null : idFormulario"
      textoGuardar="Aceptar"
      [cambios]="form.dirty"
      (cerrar)="cerrar.emit()"
    >
      <form autocomplete="off" [id]="idFormulario" [formGroup]="form" (ngSubmit)="guardar()" novalidate>
        <div class="modal-contenido">
          <div class="acciones-producto">
            <button type="button" class="menu-opcion" (click)="editar.emit()">
              <app-icono nombre="editar" /> Editar el producto
            </button>
            @if (!pagado() && !nuevo()) {
              <button type="button" class="menu-opcion peligro" (click)="quitar.emit()">
                <app-icono nombre="borrar" /> Quitar el producto
              </button>
            }
          </div>

          <!-- Precio de esta compra: con descuentos, «inicial (tachado) −descuento total» delante del final. -->
          <p class="resumen-precio" aria-live="polite">
            @if (desglose().ahorro > 0) {
              <s class="precio-inicial">{{ desglose().inicial | euros }}</s>
              <span class="descuento-total">−{{ desglose().ahorro | euros }}</span>
            }
            <strong class="precio-final">{{ desglose().final | euros }}</strong>
          </p>

          @if (pagado()) {
            <p class="aviso-pagado">
              <app-icono nombre="pagado" />
              Comprado a {{ elemento().precio | euros }} {{ textoPagado() }}: ya no se puede cambiar la cantidad
              ni los descuentos, ni quitarlo de la lista.
            </p>
          }
          <!-- Pagado: todo deshabilitado (sin tocar el formulario, para que siga calculando el precio). -->
          <fieldset class="campos-elemento" [disabled]="pagado()">

          @if (porMedida()) {
            <!-- Por peso o por volumen: lo que se compra, con su unidad (se cambia al pulsarla). -->
            <div class="dato-elemento">
              <span>{{ elemento().forma === 'peso' ? 'Peso' : 'Volumen' }}</span>
              <span class="medida medida-compra">
                <input
                  autocomplete="off"
                  type="number"
                  min="0"
                  step="any"
                  inputmode="decimal"
                  class="sin-flechas"
                  formControlName="medida"
                  #campoMedida
                  [attr.aria-label]="elemento().forma === 'peso' ? 'Peso a comprar' : 'Volumen a comprar'"
                />
                <button
                  type="button"
                  class="boton-unidad"
                  [title]="'Unidad: ' + textoUnidad() + '. Pulsa para cambiarla.'"
                  (mousedown)="$event.preventDefault()"
                  (click)="cambiarUnidad(); campoMedida.focus()"
                >
                  {{ textoUnidad() }}
                </button>
              </span>
              <!-- × precio del producto y, a la derecha, el precio inicial (cantidad × precio). -->
              <span class="formula">× <strong class="precio-producto">{{ desglose().precio }}</strong></span>
              <span class="precio-inicial-linea">{{ desglose().inicial | euros }}</span>
            </div>
            @if (enviado() && form.controls.medida.invalid) {
              <small class="error">{{ elemento().forma === 'peso' ? 'El peso' : 'El volumen' }} debe ser mayor que 0.</small>
            }
          } @else {
          <div class="dato-elemento">
            <span>Cantidad</span>
            <div class="selector-unidades">
              <button
                type="button"
                class="btn-icono"
                title="Una menos"
                [disabled]="unidades() <= minimo()"
                (click)="sumar(-1)"
              >
                <app-icono nombre="menos" />
              </button>
              <input autocomplete="off"
                type="number"
                [min]="minimo()"
                step="1"
                inputmode="numeric"
                aria-label="Cantidad"
                class="sin-flechas"
                formControlName="unidades"
              />
              <button type="button" class="btn-icono" title="Una más" (click)="sumar(1)">
                <app-icono nombre="nuevo" />
              </button>
            </div>
              <!-- × precio del producto y, a la derecha, el precio inicial (cantidad × precio). -->
              <span class="formula">× <strong class="precio-producto">{{ desglose().precio }}</strong></span>
              <span class="precio-inicial-linea">{{ desglose().inicial | euros }}</span>
          </div>
          @if (enviado() && form.controls.unidades.invalid) {
            <small class="error">La cantidad es un número entero, {{ minimo() }} o más.</small>
          }
          }

          <!-- Descuentos de esta compra: se pueden combinar los tres. -->
          <section class="seccion-descuentos">
            <div class="descuentos">
              <div class="descuento">
                <input autocomplete="off" type="checkbox" formControlName="dtoPorcentajeActivo" aria-label="Aplicar descuento del porcentaje" />
                <span>Descuento del</span>
                <span class="valores">
                <input autocomplete="off"
                  type="number"
                  min="0"
                  max="100"
                  step="any"
                  inputmode="decimal"
                  class="sin-flechas"
                  formControlName="dtoPorcentaje"
                  aria-label="Porcentaje de descuento"
                />
                </span>
                <span>%</span>
                <span class="importe-descuento">@if (form.controls.dtoPorcentajeActivo.value) {−{{ desglose().porcentaje | euros }}}</span>
              </div>
              @if (!porMedida()) {
              <div class="descuento">
                <input autocomplete="off" type="checkbox" formControlName="dtoSegundaActivo" aria-label="Aplicar descuento de la segunda unidad" />
                <span>Segunda unidad al</span>
                <span class="valores">
                <input autocomplete="off"
                  type="number"
                  min="0"
                  max="100"
                  step="any"
                  inputmode="decimal"
                  class="sin-flechas"
                  formControlName="dtoSegunda"
                  aria-label="Porcentaje del precio de la segunda unidad"
                />
                </span>
                <span>%</span>
                <span class="importe-descuento">@if (form.controls.dtoSegundaActivo.value) {−{{ desglose().segunda | euros }}}</span>
              </div>
              <div class="descuento">
                <input autocomplete="off" type="checkbox" formControlName="loteActivo" aria-label="Aplicar descuento por lote" />
                <!-- «Precio de [paga] por» hace de texto: el último recuadro se alinea con los de arriba. -->
                <span class="valores">
                <span>Precio de</span>
                <input autocomplete="off"
                  type="number"
                  min="1"
                  step="1"
                  inputmode="numeric"
                  class="sin-flechas dos-cifras"
                  formControlName="paga"
                  aria-label="Productos que pagas"
                />
                <span>x</span>
                </span>
                <span class="valores">
                <input autocomplete="off"
                  type="number"
                  min="2"
                  step="1"
                  inputmode="numeric"
                  class="sin-flechas dos-cifras"
                  formControlName="lleva"
                  aria-label="Productos que te llevas"
                />
                </span>
                <span></span>
                <span class="importe-descuento">@if (form.controls.loteActivo.value) {−{{ desglose().lote | euros }}}</span>
              </div>
              }
              @if (form.hasError('descuentos')) {
                <small class="error">{{ form.getError('descuentos') }}</small>
              } @else if (!porMedida()) {
                <small class="ayuda"
                  >En «Precio de 2 x 3» pagas 2 y te llevas 3; el segundo número es la cantidad mínima.
                  Con «Segunda unidad», al menos 2.</small
                >
              }
            </div>
          </section>
          </fieldset>
        </div>
      </form>
    </app-modal>
  `,

  styles: `
    :host(.oculta) {
      display: none;
    }

    .campos-elemento {
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;

      &:disabled input[type='number'] {
        background: #f3f5f8;
        color: var(--texto-suave);
      }
    }

    .aviso-pagado {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0 0 14px;
      padding: 8px 10px;
      border-radius: 8px;
      background: var(--positivo-suave);
      color: var(--positivo);
      font-size: 13px;
      font-weight: 600;

      .icono {
        flex-shrink: 0;
      }
    }

    .acciones-producto {
      display: grid;
      margin: 0 -8px 10px;
      padding-bottom: 10px;
      border-bottom: 1px solid var(--borde);
    }

    .resumen-descuento {
      display: none;
    }

    .medida-compra {
      display: flex;
      align-items: center;
      width: 125px;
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
      border: 0;
      border-radius: 6px;
      background: var(--fondo);
      color: var(--primario-oscuro);
      font-weight: 600;
      cursor: pointer;
    }

    .dato-elemento {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 14px;
      font-size: 14px;
      font-weight: 600;

      .selector-unidades {
        justify-content: flex-start;
      }
    }

    .seccion-descuentos {
      padding-top: 10px;
      border-top: 1px solid var(--borde);
    }

    // [inicial tachado] −[descuento total] [final], a la derecha.
    .resumen-precio {
      display: flex;
      justify-content: flex-end;
      align-items: baseline;
      flex-wrap: wrap;
      gap: 4px 10px;
      margin: 0 0 12px;
      padding-bottom: 10px;
      border-bottom: 1px solid var(--borde);
      font-size: 14px;
    }

    .precio-inicial {
      color: var(--texto-suave);
    }

    .descuento-total,
    .importe-descuento {
      color: var(--negativo);
    }

    .precio-final {
      font-size: 18px;
      font-weight: 700;
      color: var(--positivo);
    }

    // «Cantidad − [7] + × 1,20 €» y, a la derecha, «8,40 €».
    .formula {
      margin-left: -4px;
      font-weight: 400;
      color: var(--texto-suave);
      white-space: nowrap;

      .precio-producto {
        color: var(--texto);
      }
    }

    .precio-inicial-linea {
      margin-left: auto;
      font-weight: 400;
      white-space: nowrap;
    }

    // Una rejilla para las tres filas: los valores pegados al texto y alineados entre sí por la derecha; lo
    // que quita cada uno, al final (el espacio libre queda a la derecha).
    .descuentos {
      display: grid;
      grid-template-columns: max-content max-content max-content max-content 1fr;
      align-items: center;
      gap: 8px 6px;
      padding: 4px 0 4px;
      font-size: 13px;

      > small {
        grid-column: 1 / -1;
      }
    }

    .descuento {
      display: contents;

      > span {
        white-space: nowrap;
      }

      input[type='number'] {
        width: calc(3ch + 12px);
        padding-left: 4px;
        padding-right: 4px;
        text-align: right;
      }

      // Los del lote, para 2 cifras.
      input.dos-cifras {
        width: calc(2ch + 12px);
        text-align: center;
      }

      input[type='checkbox'] {
        width: 16px;
        height: 16px;
        margin: 0;
        accent-color: var(--primario);
      }
    }

    .valores {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    // El último recuadro del lote (más estrecho) se alinea por la derecha con los de arriba.
    .valores:has(> .dos-cifras:only-child) {
      justify-content: flex-end;
    }

    .importe-descuento {
      text-align: right;
      white-space: nowrap;
    }
  `,
})
export class ElementoForm implements OnInit {
  /** El producto de la lista (con su producto y sus importes). */
  readonly elemento = input.required<ElementoDetallado>();
  /** Ya pagado: solo se puede consultar (y editar la ficha del producto). */
  readonly pagado = input(false);
  /** Producto nuevo que aún no está en la lista (se añade al aceptar). */
  readonly nuevo = input(false);
  readonly cerrar = output<void>();
  readonly guardado = output<DatosElemento>();
  /** Se pide editar la ficha del producto. */
  readonly editar = output<void>();
  /** Se pide quitar el producto de la lista. */
  readonly quitar = output<void>();

  protected readonly idFormulario = idFormulario('elemento');
  protected readonly enviado = signal(false);

  protected readonly form = inject(FormBuilder).group(
    {
      unidades: [1 as number | null, [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)]],
      dtoPorcentajeActivo: [false],
      dtoPorcentaje: [null as number | null, [Validators.min(0.01), Validators.max(100)]],
      dtoSegundaActivo: [false],
      dtoSegunda: [POR_DEFECTO.segunda as number | null, [Validators.min(0), Validators.max(99.99)]],
      loteActivo: [false],
      /** Peso o volumen a comprar (por peso o por volumen). */
      medida: [null as number | null, [Validators.min(0.000001)]],
      unidadMedida: [null as ElementoLista['unidadMedida']],
      lleva: [POR_DEFECTO.lleva as number | null],
      paga: [POR_DEFECTO.paga as number | null],
    },
    { validators: [descuentosCorrectos] },
  );

  private readonly valores = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  protected readonly unidades = computed(() => numero(this.valores().unidades) ?? 0);

  /** Producto por peso o por volumen: se compra una medida, no unidades. */
  protected readonly porMedida = computed(() => this.elemento().forma === 'peso' || this.elemento().forma === 'volumen');

  protected readonly textoUnidad = computed(() => {
    const u = this.valores().unidadMedida ?? (this.elemento().forma === 'peso' ? 'kg' : 'l');
    return TEXTO_UNIDAD[u];
  });

  /** «la unidad», «el kilo» o «el litro» (el precio con que se pagó). */
  protected readonly textoPagado = computed(
    () => ({ peso: 'el kilo', volumen: 'el litro' })[this.elemento().forma as 'peso'] ?? 'la unidad',
  );

  /** Cantidad mínima: la del lote si está activo (y es válido), 2 con «2ª unidad»; si no, 1. */
  protected readonly minimo = computed(() => this.minimoDe(this.valores()));

  /**
   * De qué sale el precio: el inicial (cantidad × precio), lo que quita cada descuento (en el orden en que se
   * aplican: lote, 2ª unidad y porcentaje), su suma y el final.
   */
  protected readonly desglose = computed(() => {
    const v = this.valores();
    const e = this.elemento();
    const precio = formatearEuros(e.precio) + SUFIJO_FORMA[e.forma];
    const d = this.descuentosDe(v);
    const porcentaje = d?.porcentaje ?? null;
    let pasos: number[];
    if (this.porMedida()) {
      const cantidad = cantidadCompra(e.forma, {
        unidades: 1,
        medida: numero(v.medida) ?? 0,
        unidadMedida: v.unidadMedida ?? (e.forma === 'peso' ? 'kg' : 'l'),
      });
      const sin = importeCompra(e, cantidad, null, null).importe;
      const con = importeCompra(e, cantidad, null, porcentaje != null ? { porcentaje, segunda: null } : null).importe;
      pasos = [sin, sin, sin, con];
    } else {
      const unidades = this.unidades();
      const lote = this.loteDe(v);
      const segunda = d?.segunda ?? null;
      // Importe acumulado al ir añadiendo cada descuento.
      pasos = [
        importeCompra(e, unidades, null, null).importe,
        importeCompra(e, unidades, lote, null).importe,
        importeCompra(e, unidades, lote, segunda != null ? { porcentaje: null, segunda } : null).importe,
        importeCompra(e, unidades, lote, d).importe,
      ];
    }
    return {
      precio,
      inicial: pasos[0],
      lote: pasos[0] - pasos[1],
      segunda: pasos[1] - pasos[2],
      porcentaje: pasos[2] - pasos[3],
      ahorro: pasos[0] - pasos[3],
      final: pasos[3],
    };
  });

  constructor() {
    const c = this.form.controls;
    // Escribir un valor activa su casilla; vaciarlo la desactiva.
    const casilla = (valor: AbstractControl, activo: AbstractControl, otro?: AbstractControl) =>
      valor.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => {
        const algo = !vacio(v);
        const otroVacio = !otro || vacio(otro.value);
        if (algo && !activo.value) activo.setValue(true);
        if (!algo && otroVacio && activo.value) activo.setValue(false);
      });
    casilla(c.dtoPorcentaje, c.dtoPorcentajeActivo);
    casilla(c.dtoSegunda, c.dtoSegundaActivo);
    casilla(c.lleva, c.loteActivo, c.paga);
    casilla(c.paga, c.loteActivo, c.lleva);
    // Con lote o «2ª unidad», la cantidad sube hasta la mínima.
    const controles: AbstractControl[] = [c.loteActivo, c.lleva, c.paga, c.dtoSegundaActivo];
    for (const control of controles) {
      control.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
        const minimo = this.minimoDe(this.form.getRawValue());
        if ((numero(c.unidades.value) ?? 0) < minimo) c.unidades.setValue(minimo);
      });
    }
    // Si se cambia la forma del precio del producto (editando su ficha), se ajusta lo que se compra.
    effect(() => {
      const forma = this.elemento().forma;
      untracked(() => this.ajustarForma(forma));
    });
  }

  /** Forma del precio con que se preparó el formulario. */
  private formaActual: string | null = null;

  /** Por peso o por volumen: medida obligatoria (1 Kg o 1 Lt si no hay) con la unidad que le toca. */
  private ajustarForma(forma: string): void {
    if (this.formaActual === null || forma === this.formaActual) return;
    this.formaActual = forma;
    const c = this.form.controls;
    if (forma === 'peso' || forma === 'volumen') {
      const unidades = forma === 'peso' ? ['kg', 'g'] : ['l', 'ml'];
      if (!unidades.includes(c.unidadMedida.value ?? '')) {
        c.unidadMedida.setValue(unidades[0] as ElementoLista['unidadMedida'], { emitEvent: false });
        c.medida.setValue(1, { emitEvent: false });
      }
      if (numero(c.medida.value) == null) c.medida.setValue(1, { emitEvent: false });
      c.medida.addValidators(Validators.required);
    } else {
      c.medida.removeValidators(Validators.required);
    }
    c.medida.updateValueAndValidity({ emitEvent: false });
    this.form.updateValueAndValidity();
  }

  ngOnInit(): void {
    const e = this.elemento();
    this.form.reset({
      unidades: e.unidades,
      dtoPorcentajeActivo: e.descuentos?.porcentaje != null,
      dtoPorcentaje: e.descuentos?.porcentaje ?? null,
      dtoSegundaActivo: e.descuentos?.segunda != null,
      dtoSegunda: e.descuentos?.segunda ?? POR_DEFECTO.segunda,
      loteActivo: !!e.lote,
      lleva: e.lote?.lleva ?? POR_DEFECTO.lleva,
      paga: e.lote?.paga ?? POR_DEFECTO.paga,
      medida: e.medida ?? (this.porMedida() ? 1 : null),
      unidadMedida: e.unidadMedida ?? (e.forma === 'peso' ? 'kg' : e.forma === 'volumen' ? 'l' : null),
    }, { emitEvent: false });
    if (this.porMedida()) this.form.controls.medida.addValidators(Validators.required);
    this.formaActual = e.forma;
    // Sin emitir por control (si no, los valores por defecto marcarían sus casillas); sí el del grupo.
    this.form.updateValueAndValidity();
  }

  /** Kg ↔ Gr o Lt ↔ mL: la cifra se convierte (1,5 Kg → 1500 Gr). */
  protected cambiarUnidad(): void {
    const c = this.form.controls;
    const peso = this.elemento().forma === 'peso';
    const actual = c.unidadMedida.value ?? (peso ? 'kg' : 'l');
    const nueva = peso ? (actual === 'kg' ? 'g' : 'kg') : actual === 'l' ? 'ml' : 'l';
    const m = numero(c.medida.value);
    const factor = nueva === 'g' || nueva === 'ml' ? 1000 : 0.001;
    c.unidadMedida.setValue(nueva);
    if (m != null) c.medida.setValue(Number((m * factor).toFixed(3)));
    this.form.markAsDirty();
  }

  protected sumar(cambio: number): void {
    const c = this.form.controls.unidades;
    c.setValue(Math.max(this.minimo(), (numero(c.value) ?? 0) + cambio));
    c.markAsDirty();
  }

  private minimoDe(v: typeof this.form.value): number {
    return Math.max(this.loteDe(v)?.lleva ?? 1, v.dtoSegundaActivo ? 2 : 1);
  }

  private loteDe(v: typeof this.form.value): Lote | null {
    return v.loteActivo ? loteValido({ lleva: numero(v.lleva), paga: numero(v.paga) }) : null;
  }

  private descuentosDe(v: typeof this.form.value): Descuentos | null {
    return descuentosValidos({
      porcentaje: v.dtoPorcentajeActivo ? numero(v.dtoPorcentaje) : null,
      segunda: v.dtoSegundaActivo ? numero(v.dtoSegunda) : null,
    });
  }

  protected guardar(): void {
    if (this.pagado()) return;
    this.enviado.set(true);
    const v = this.form.getRawValue();
    if (this.porMedida()) {
      const medida = numero(v.medida);
      if (this.form.invalid || medida == null || medida <= 0) return;
      const d = this.descuentosDe(v);
      this.guardado.emit({
        unidades: 1,
        lote: null,
        descuentos: d?.porcentaje != null ? { porcentaje: d.porcentaje, segunda: null } : null,
        medida,
        unidadMedida: v.unidadMedida ?? (this.elemento().forma === 'peso' ? 'kg' : 'l'),
      });
      return;
    }
    const unidades = numero(v.unidades);
    if (this.form.invalid || unidades == null || unidades < this.minimo()) return;
    this.guardado.emit({
      unidades,
      lote: this.loteDe(v),
      descuentos: this.descuentosDe(v),
      medida: null,
      unidadMedida: null,
    });
  }
}
