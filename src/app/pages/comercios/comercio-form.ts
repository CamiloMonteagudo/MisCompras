import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DatosStore } from '../../core/datos.store';
import { Comercio } from '../../core/modelos';
import { Modal, idFormulario } from '../../shared/modal';

/** Formulario modal para crear o editar un comercio. */
@Component({
  selector: 'app-comercio-form',
  imports: [Modal, ReactiveFormsModule],
  template: `
    <app-modal
      [titulo]="comercio() ? 'Editar comercio' : 'Nuevo comercio'"
      [formulario]="idFormulario"
      [textoGuardar]="comercio() ? 'Guardar cambios' : 'Crear comercio'"
      [cambios]="form.dirty"
      (cerrar)="cerrar.emit()"
    >
      <form autocomplete="off" [id]="idFormulario" [formGroup]="form" (ngSubmit)="guardar()" novalidate>
        <div class="modal-contenido">
          <label class="campo">
            <span>Nombre</span>
            <input autocomplete="off" formControlName="nombre" maxlength="60" autofocus placeholder="Ej.: Mercadona, Frutería Paco, Amazon" />
            @if (enviado() && form.controls.nombre.invalid) {
              <small class="error">El nombre es obligatorio.</small>
            } @else if (duplicado()) {
              <small class="error">Ya existe un comercio con ese nombre.</small>
            }
          </label>
          <label class="campo">
            <span>Dirección <em>(opcional)</em></span>
            <input autocomplete="off" formControlName="direccion" maxlength="120" placeholder="Calle, barrio o web" />
          </label>
          <label class="campo">
            <span>Notas <em>(opcional)</em></span>
            <textarea autocomplete="off" formControlName="notas" rows="2" maxlength="500" placeholder="Horario, día de mercado…"></textarea>
          </label>
        </div>
      </form>
    </app-modal>
  `,
})
export class ComercioForm implements OnInit {
  /** Comercio a editar; si no se indica, se crea uno nuevo. */
  readonly comercio = input<Comercio | null>(null);
  readonly cerrar = output<void>();
  readonly guardado = output<Comercio>();

  private readonly store = inject(DatosStore);
  protected readonly enviado = signal(false);
  protected readonly duplicado = signal(false);
  protected readonly idFormulario = idFormulario('comercio');

  protected readonly form = inject(FormBuilder).nonNullable.group({
    nombre: ['', [Validators.required, Validators.pattern(/\S/)]],
    direccion: [''],
    notas: [''],
  });

  ngOnInit(): void {
    const c = this.comercio();
    if (c) this.form.setValue({ nombre: c.nombre, direccion: c.direccion, notas: c.notas });
  }

  protected guardar(): void {
    this.enviado.set(true);
    const datos = this.form.getRawValue();
    this.duplicado.set(this.store.existeNombreComercio(datos.nombre, this.comercio()?.id));
    if (this.form.invalid || this.duplicado()) return;

    const actual = this.comercio();
    if (actual) {
      this.store.actualizarComercio(actual.id, datos);
      this.guardado.emit({ ...actual, ...datos });
    } else {
      this.guardado.emit(this.store.crearComercio(datos));
    }
  }
}
