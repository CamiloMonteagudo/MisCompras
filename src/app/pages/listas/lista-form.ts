import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DatosLista, ListaCompra } from '../../core/modelos';
import { hoyIso } from '../../core/utilidades';
import { Icono } from '../../shared/icono';
import { Modal, idFormulario } from '../../shared/modal';

/** Nombre propuesto para una lista nueva: «Compra del 24 de octubre». */
const nombrePropuesto = (): string =>
  `Compra del ${new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}`;

/**
 * Formulario modal con los datos de una lista: para crearla, editarla o duplicarla (en ese caso
 * `lista` es la de origen y se guarda como lista nueva). Solo devuelve los datos; quien lo abre
 * los guarda.
 */
@Component({
  selector: 'app-lista-form',
  imports: [Modal, ReactiveFormsModule, Icono],
  template: `
    <app-modal
      [titulo]="titulo()"
      [formulario]="idFormulario"
      [textoGuardar]="modo() === 'editar' ? 'Guardar cambios' : 'Crear lista'"
      [cambios]="form.dirty"
      (cerrar)="cerrar.emit()"
    >
      <form autocomplete="off" [id]="idFormulario" [formGroup]="form" (ngSubmit)="guardar()" novalidate>
        <div class="modal-contenido">
          @if (modo() === 'editar' && lista(); as l) {
            <!-- Acciones de la lista (en la cabecera de la página solo queda el lápiz). -->
            <div class="acciones-lista">
              @if (l.cerrada) {
                <button type="button" class="menu-opcion" (click)="hecha.emit()">
                  <app-icono nombre="repetir" /> Reabrir la lista
                </button>
              } @else {
                <button type="button" class="menu-opcion" [disabled]="!puedeCerrarse()" (click)="hecha.emit()">
                  <app-icono nombre="confirmar" /> Marcar la lista como hecha
                </button>
              }
              <button type="button" class="menu-opcion" (click)="repetir.emit()">
                <app-icono nombre="duplicar" /> Repetir la lista
              </button>
              <button type="button" class="menu-opcion peligro" (click)="borrar.emit()">
                <app-icono nombre="borrar" /> Borrar la lista
              </button>
            </div>
          }
          @if (modo() === 'duplicar') {
            <p class="ayuda">La lista nueva tendrá los mismos productos y unidades, sin marcar como comprados.</p>
          }
          <label class="campo">
            <span>Nombre</span>
            <input autocomplete="off" formControlName="nombre" maxlength="60" autofocus />
            @if (enviado() && form.controls.nombre.invalid) {
              <small class="error">El nombre es obligatorio.</small>
            }
          </label>
          <label class="campo">
            <span>Fecha prevista</span>
            <input autocomplete="off" type="date" formControlName="fecha" />
            @if (enviado() && form.controls.fecha.invalid) {
              <small class="error">Indica la fecha.</small>
            }
          </label>
          <label class="campo">
            <span>Notas <em>(opcional)</em></span>
            <textarea autocomplete="off" formControlName="notas" rows="2" maxlength="500"></textarea>
          </label>
        </div>
      </form>
    </app-modal>
  `,
  styles: `
    .acciones-lista {
      display: grid;
      margin: 0 -8px 10px;
      padding-bottom: 10px;
      border-bottom: 1px solid var(--borde);
    }
  `,
})
export class ListaForm implements OnInit {
  readonly lista = input<ListaCompra | null>(null);
  readonly modo = input<'crear' | 'editar' | 'duplicar'>('crear');
  /** Al editar: se puede marcar como hecha (tiene productos). */
  readonly puedeCerrarse = input(true);
  readonly cerrar = output<void>();
  /** Al editar: marcar como hecha o reabrir, repetir y borrar (las hace quien la abre). */
  readonly hecha = output<void>();
  readonly repetir = output<void>();
  readonly borrar = output<void>();
  readonly guardar$ = output<DatosLista>({ alias: 'guardar' });

  protected readonly enviado = signal(false);
  protected readonly idFormulario = idFormulario('lista');
  protected readonly form = inject(FormBuilder).nonNullable.group({
    nombre: ['', [Validators.required, Validators.pattern(/\S/)]],
    fecha: [hoyIso(), Validators.required],
    notas: [''],
  });

  protected titulo(): string {
    return { crear: 'Nueva lista', editar: 'Editar lista', duplicar: 'Repetir lista' }[this.modo()];
  }

  ngOnInit(): void {
    const l = this.lista();
    if (this.modo() === 'editar' && l) this.form.setValue({ nombre: l.nombre, fecha: l.fecha, notas: l.notas });
    else this.form.patchValue({ nombre: nombrePropuesto(), notas: l?.notas ?? '' });
  }

  protected guardar(): void {
    this.enviado.set(true);
    if (this.form.invalid) return;
    this.guardar$.emit(this.form.getRawValue());
  }
}
