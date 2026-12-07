import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DatosStore } from '../../core/datos.store';
import { DatosLista } from '../../core/modelos';
import { fechaIso } from '../../core/utilidades';
import { BotonVolver } from '../../shared/boton-volver';
import { EurosPipe, FechaPipe } from '../../shared/formato.pipes';
import { Icono } from '../../shared/icono';
import { OpcionSelector, Selector } from '../../shared/selector';
import { ListaForm } from './lista-form';

type FiltroEstado = 'pendientes' | 'cerradas' | 'todas';
type FiltroPeriodo = 'todo' | 'semana' | 'mes' | 'mes-anterior' | 'anio' | 'proximas';

/** Desde y hasta (incluidos) de cada periodo; null en los extremos abiertos. */
function rangoDe(periodo: FiltroPeriodo): [string | null, string | null] {
  const hoy = new Date();
  const a = hoy.getFullYear();
  const m = hoy.getMonth();
  switch (periodo) {
    case 'semana': {
      // Semana de lunes a domingo.
      const lunes = new Date(a, m, hoy.getDate() - ((hoy.getDay() + 6) % 7));
      return [
        fechaIso(lunes),
        fechaIso(new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + 6)),
      ];
    }
    case 'mes':
      return [fechaIso(new Date(a, m, 1)), fechaIso(new Date(a, m + 1, 0))];
    case 'mes-anterior':
      return [fechaIso(new Date(a, m - 1, 1)), fechaIso(new Date(a, m, 0))];
    case 'anio':
      return [`${a}-01-01`, `${a}-12-31`];
    case 'proximas':
      return [fechaIso(hoy), null];
    default:
      return [null, null];
  }
}

/** Listas de la compra: filtrarlas por estado, periodo y producto; crear listas nuevas. */
@Component({
  selector: 'app-listas-page',
  imports: [FormsModule, RouterLink, BotonVolver, Icono, Selector, EurosPipe, FechaPipe, ListaForm],
  templateUrl: './listas.page.html',
})
export class ListasPage {
  protected readonly store = inject(DatosStore);
  private readonly router = inject(Router);

  protected readonly estado = signal<FiltroEstado>('pendientes');
  protected readonly periodo = signal<FiltroPeriodo>('todo');
  protected readonly productoId = signal('');
  protected readonly creando = signal(false);

  protected readonly filtradas = computed(() => {
    const estado = this.estado();
    const [desde, hasta] = rangoDe(this.periodo());
    const producto = this.productoId();
    return this.store
      .listas()
      .filter(
        (l) =>
          (estado === 'todas' || l.cerrada === (estado === 'cerradas')) &&
          (!desde || l.fecha >= desde) &&
          (!hasta || l.fecha <= hasta) &&
          (!producto || l.elementos.some((e) => e.productoId === producto)),
      );
  });

  /** Suma de los totales de las listas que se ven. */
  protected readonly totalFiltradas = computed(() =>
    this.filtradas().reduce((s, l) => s + (this.store.resumenes().get(l.id)?.total ?? 0), 0),
  );

  protected readonly hayFiltro = computed(
    () => this.estado() !== 'pendientes' || this.periodo() !== 'todo' || !!this.productoId(),
  );

  /** En el móvil los filtros están plegados hasta que se pulsan. */
  protected readonly filtrosAbiertos = signal(false);

  /** Número de filtros puestos (se muestra en el botón «Filtros» del móvil). */
  protected readonly numFiltros = computed(
    () =>
      (this.estado() !== 'pendientes' ? 1 : 0) +
      (this.periodo() !== 'todo' ? 1 : 0) +
      (this.productoId() ? 1 : 0),
  );

  protected readonly opcionesPeriodo: readonly OpcionSelector[] = [
    { valor: 'todo', texto: 'Cualquier fecha' },
    { valor: 'semana', texto: 'Esta semana' },
    { valor: 'mes', texto: 'Este mes' },
    { valor: 'mes-anterior', texto: 'Mes anterior' },
    { valor: 'anio', texto: 'Este año' },
    { valor: 'proximas', texto: 'De hoy en adelante' },
  ];

  protected readonly opcionesProducto = computed<OpcionSelector[]>(() => [
    { valor: '', texto: 'Con cualquier producto' },
    ...this.store.productos().map((p) => ({ valor: p.id, texto: `Con «${p.nombre}»` })),
  ]);

  protected quitarFiltros(): void {
    this.estado.set('todas');
    this.periodo.set('todo');
    this.productoId.set('');
  }

  protected crear(datos: DatosLista): void {
    const lista = this.store.crearLista(datos);
    this.creando.set(false);
    void this.router.navigate(['/listas', lista.id]);
  }
}
