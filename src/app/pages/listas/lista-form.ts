import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DatosLista, ListaCompra } from '../../core/modelos';
import { hoyIso } from '../../core/utilidades';
import { Modal } from '../../shared/modal';

/** Nombre propuesto para una lista nueva: «Compra del 24 de octubre». */
export const nombrePropuesto = (): string =>
  `Compra del ${new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}`;

/**
 * Formulario modal con los datos de una lista: para crearla, editarla o duplicarla (en ese caso
 * `lista` es la de origen y se guarda como lista nueva). Solo devuelve los datos; quien lo abre
 * los guarda.
 */
@Component({
  selector: 'app-lista-form',
  imports: [Modal, ReactiveFormsModule],
  template: `
    <app-modal [titulo]="titulo()" (cerrar)="cerrar.emit()">
      <form [formGroup]="form" (ngSubmit)="guardar()" novalidate>
        <div class="modal-contenido">
          @if (modo() === 'duplicar') {
            <p class="ayuda">La lista nueva tendrá los mismos productos y unidades, sin marcar como comprados.</p>
          }
          <label class="campo">
            <span>Nombre</span>
            <input formControlName="nombre" maxlength="60" autofocus />
            @if (enviado() && form.controls.nombre.invalid) {
              <small class="error">El nombre es obligatorio.</small>
            }
          </label>
          <label class="campo">
            <span>Fecha prevista</span>
            <input type="date" formControlName="fecha" />
            @if (enviado() && form.controls.fecha.invalid) {
              <small class="error">Indica la fecha.</small>
            }
          </label>
          <label class="campo">
            <span>Notas <em>(opcional)</em></span>
            <textarea formControlName="notas" rows="2" maxlength="500"></textarea>
          </label>
        </div>
        <footer class="modal-pie">
          <button type="button" class="btn" (click)="cerrar.emit()">Cancelar</button>
          <button type="submit" class="btn btn-primario">{{ modo() === 'editar' ? 'Guardar cambios' : 'Crear lista' }}</button>
        </footer>
      </form>
    </app-modal>
  `,
})
export class ListaForm implements OnInit {
  readonly lista = input<ListaCompra | null>(null);
  readonly modo = input<'crear' | 'editar' | 'duplicar'>('crear');
  readonly cerrar = output<void>();
  readonly guardar$ = output<DatosLista>({ alias: 'guardar' });

  protected readonly enviado = signal(false);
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
