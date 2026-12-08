import { DatosStore } from '../../core/datos.store';
import { Comercio } from '../../core/modelos';
import { DialogosService } from '../../shared/dialogos.service';

/** Pide confirmación y borra el comercio con sus productos. Devuelve si se ha borrado. */
export async function borrarComercio(store: DatosStore, dialogos: DialogosService, c: Comercio): Promise<boolean> {
  if (store.comerciosConPagados().has(c.id)) {
    const listas = store.listasConPagoDe(store.productosDe(c.id).map((p) => p.id));
    dialogos.avisar(
      `«${c.nombre}» no se puede borrar: tiene productos ya comprados en ${listas} lista(s). Borra esas listas para poder borrarlo.`,
      'error',
    );
    return false;
  }
  const productos = store.productosDe(c.id).length;
  const listas = store.listasConComercio(c.id);
  const ok = await dialogos.confirmar({
    titulo: 'Borrar comercio',
    mensaje:
      `¿Seguro que quieres borrar «${c.nombre}»?` +
      (productos > 0 ? `\n\nSe borrarán también sus ${productos} producto(s)` : '') +
      (productos > 0 && listas > 0 ? `, que se quitarán de ${listas} lista(s) de la compra.` : productos > 0 ? '.' : ''),
    aceptar: 'Borrar comercio',
    peligro: true,
  });
  if (!ok) return false;
  store.borrarComercio(c.id);
  dialogos.avisar(`Comercio «${c.nombre}» borrado.`);
  return true;
}
