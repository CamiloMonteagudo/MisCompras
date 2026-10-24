import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { DatosStore } from '../../core/datos.store';
import { DatosProducto, PRESENTACIONES, Producto, UNIDADES_PESO, UNIDADES_VOLUMEN } from '../../core/modelos';
import { aCentimos, aEuros, hoyIso, preciosReferencia } from '../../core/utilidades';
import { EurosPipe } from '../../shared/formato.pipes';
import { Modal } from '../../shared/modal';

/** Número opcional y mayor que 0. */
const positivoOpcional = (c: AbstractControl): ValidationErrors | null =>
  c.value == null || c.value === '' || c.value > 0 ? null : { positivo: true };

/**
 * Formulario modal para crear o editar un producto. Se crea dentro de un comercio (`inicial.comercioId`);
 * al editarlo se puede pasar a otro comercio.
 */
@Component({
  selector: 'app-producto-form',
  imports: [Modal, ReactiveFormsModule, EurosPipe],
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

          @if (producto()) {
            <label class="campo">
              <span>Comercio</span>
              <select formControlName="comercioId">
                @for (c of store.comercios(); track c.id) {
                  <option [ngValue]="c.id">{{ c.nombre }}</option>
                }
              </select>
            </label>
          }

          <div class="fila-campos">
            <label class="campo">
              <span>Unidad</span>
              <input formControlName="unidad" list="presentaciones" maxlength="30" placeholder="paquete, caja, botella…" />
              <datalist id="presentaciones">
                @for (p of presentaciones; track p) {
                  <option [value]="p"></option>
                }
              </datalist>
            </label>
            <label class="campo">
              <span>Cantidad</span>
              <input type="number" min="1" step="1" formControlName="cantidad" />
              @if (enviado() && form.controls.cantidad.invalid) {
                <small class="error">Un número entero, 1 o más.</small>
              } @else {
                <small class="ayuda">Unidades que trae (p. ej. 8 croquetas).</small>
              }
            </label>
          </div>

          <div class="fila-campos">
            <label class="campo">
              <span>Peso <em>(opcional)</em></span>
              <span class="con-unidad">
                <input type="number" min="0" step="any" formControlName="peso" />
                <select formControlName="unidadPeso" aria-label="Unidad de peso">
                  @for (u of unidadesPeso; track u) {
                    <option [value]="u">{{ u }}</option>
                  }
                </select>
              </span>
              @if (enviado() && form.controls.peso.invalid) {
                <small class="error">Debe ser mayor que 0.</small>
              }
            </label>
            <label class="campo">
              <span>Volumen <em>(opcional)</em></span>
              <span class="con-unidad">
                <input type="number" min="0" step="any" formControlName="volumen" />
                <select formControlName="unidadVolumen" aria-label="Unidad de volumen">
                  @for (u of unidadesVolumen; track u) {
                    <option [value]="u">{{ u }}</option>
                  }
                </select>
              </span>
              @if (enviado() && form.controls.volumen.invalid) {
                <small class="error">Debe ser mayor que 0.</small>
              }
            </label>
          </div>

          <label class="campo">
            <span>Precio (€) <em>(opcional)</em></span>
            <input type="number" min="0" step="0.01" formControlName="precio" placeholder="Precio del producto completo" />
            @if (enviado() && form.controls.precio.invalid) {
              <small class="error">Debe ser mayor que 0.</small>
            } @else if (referencias(); as r) {
              <small class="ayuda">
                @if (r.unidad != null) { {{ r.unidad | euros }} por unidad }
                @if (r.unidad != null && (r.kilo != null || r.litro != null)) { · }
                @if (r.kilo != null) { {{ r.kilo | euros }}/kg }
                @if (r.kilo != null && r.litro != null) { · }
                @if (r.litro != null) { {{ r.litro | euros }}/l }
              </small>
            }
          </label>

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

          <label class="campo">
            <span>Notas <em>(opcional)</em></span>
            <textarea formControlName="notas" rows="2" maxlength="500"></textarea>
          </label>
        </div>
        <footer class="modal-pie">
          <button type="button" class="btn" (click)="cerrar.emit()">Cancelar</button>
          <button type="submit" class="btn btn-primario">{{ producto() ? 'Guardar cambios' : 'Crear producto' }}</button>
        </footer>
      </form>
    </app-modal>
  `,
  styles: `
    .con-unidad {
      display: flex;
      gap: 6px;

      input {
        flex: 1;
        min-width: 0;
      }

      select {
        width: 64px;
      }
    }
  `,
})
export class ProductoForm implements OnInit {
  /** Producto a editar; si no se indica, se crea uno nuevo. */
  readonly producto = input<Producto | null>(null);
  /** Valores al crear; `comercioId` es obligatorio (el comercio en que se crea). */
  readonly inicial = input<Partial<DatosProducto>>({});
  readonly cerrar = output<void>();
  readonly guardado = output<Producto>();

  protected readonly store = inject(DatosStore);
  protected readonly presentaciones = PRESENTACIONES;
  protected readonly unidadesPeso = UNIDADES_PESO;
  protected readonly unidadesVolumen = UNIDADES_VOLUMEN;
  protected readonly enviado = signal(false);

  protected readonly form = inject(FormBuilder).group({
    nombre: ['', [Validators.required, Validators.pattern(/\S/)]],
    comercioId: ['', Validators.required],
    unidad: ['unidad'],
    cantidad: [1 as number | null, [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)]],
    precio: [null as number | null, positivoOpcional],
    peso: [null as number | null, positivoOpcional],
    unidadPeso: ['g' as Producto['unidadPeso']],
    volumen: [null as number | null, positivoOpcional],
    unidadVolumen: ['ml' as Producto['unidadVolumen']],
    fechaIncorporacion: [hoyIso(), Validators.required],
    fechaCaducidad: [null as string | null],
    notas: [''],
  });

  private readonly valores = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  /** Precios por unidad, kilo y litro según lo escrito (null si no hay nada que mostrar). */
  protected readonly referencias = computed(() => {
    const v = this.valores();
    if (!(Number(v.precio) > 0)) return null;
    const r = preciosReferencia(this.datosDe(this.form.getRawValue()) as Producto);
    return r.unidad ?? r.kilo ?? r.litro ? r : null;
  });

  ngOnInit(): void {
    const p = this.producto();
    const d: Partial<DatosProducto> = p ?? this.inicial();
    this.form.patchValue({
      ...d,
      precio: d.precio == null ? null : aEuros(d.precio),
    });
  }

  /** «Nuevo producto en Mercadona» al crear. */
  protected titulo(): string {
    if (this.producto()) return 'Editar producto';
    const c = this.store.comercio(this.form.controls.comercioId.value ?? '');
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
      unidad: v.unidad ?? '',
      cantidad: Number(v.cantidad) || 1,
      precio: precio == null ? null : aCentimos(precio),
      peso: numero(v.peso),
      unidadPeso: v.unidadPeso ?? 'g',
      volumen: numero(v.volumen),
      unidadVolumen: v.unidadVolumen ?? 'ml',
      fechaIncorporacion: v.fechaIncorporacion || hoyIso(),
      fechaCaducidad: v.fechaCaducidad || null,
      notas: v.notas ?? '',
    };
  }
}
