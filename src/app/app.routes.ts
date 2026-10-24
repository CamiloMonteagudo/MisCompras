import { Routes } from '@angular/router';
import { CategoriasPage } from './pages/categorias/categorias.page';
import { ComerciosPage } from './pages/comercios/comercios.page';
import { DetalleComercioPage } from './pages/comercios/detalle-comercio.page';
import { DetalleListaPage } from './pages/listas/detalle-lista.page';
import { ListasPage } from './pages/listas/listas.page';
import { ProductosPage } from './pages/productos/productos.page';

export const routes: Routes = [
  { path: '', component: ListasPage, title: 'Mis Compras' },
  { path: 'listas/:id', component: DetalleListaPage, title: 'Mis Compras · Lista' },
  { path: 'productos', component: ProductosPage, title: 'Mis Compras · Productos' },
  { path: 'comercios', component: ComerciosPage, title: 'Mis Compras · Comercios' },
  { path: 'comercios/:id', component: DetalleComercioPage, title: 'Mis Compras · Comercio' },
  { path: 'categorias', component: CategoriasPage, title: 'Mis Compras · Categorías' },
  { path: '**', redirectTo: '' },
];
