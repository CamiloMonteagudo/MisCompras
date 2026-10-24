// Sirve la versión compilada (dist/Compras/browser) en http://localhost:4300 para instalar la
// aplicación en este ordenador (Chrome/Edge: icono «Instalar» de la barra de direcciones).
// Uso: npm run local   (compila y sirve)   ·   node scripts/servir.mjs   (solo sirve)
//
// El puerto no debe cambiar: los datos de la aplicación instalada van ligados a esta dirección.
// Una vez instalada abre aunque este servidor no esté en marcha (el service worker la guarda);
// hace falta tenerlo en marcha solo para instalarla y para recibir las versiones nuevas.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const PUERTO = 4300;
const RAIZ = fileURLToPath(new URL('../dist/Compras/browser/', import.meta.url));

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

/** Igual que en Vercel: lo que decide si hay versión nueva no se guarda en la caché del navegador. */
const SIN_CACHE = new Set(['/', '/index.html', '/ngsw-worker.js', '/ngsw.json', '/manifest.webmanifest']);

createServer(async (peticion, respuesta) => {
  const ruta = decodeURIComponent(new URL(peticion.url ?? '/', 'http://localhost').pathname);
  const relativa = normalize(ruta === '/' ? '/index.html' : ruta);
  const archivo = join(RAIZ, relativa);
  if (!archivo.startsWith(RAIZ)) {
    respuesta.writeHead(403).end();
    return;
  }
  try {
    const contenido = await readFile(archivo);
    respuesta.writeHead(200, {
      'Content-Type': TIPOS[extname(archivo)] ?? 'application/octet-stream',
      'Cache-Control': SIN_CACHE.has(ruta) ? 'no-cache' : 'public, max-age=31536000, immutable',
    });
    respuesta.end(contenido);
  } catch {
    respuesta.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('No encontrado');
  }
})
  .on('error', (error) => {
    if (error.code !== 'EADDRINUSE') throw error;
    console.error(
      `El puerto ${PUERTO} ya está en uso: probablemente Mis Compras ya se está sirviendo en otra terminal ` +
        `(ábrela en http://localhost:${PUERTO}). Para servirla desde aquí, cierra antes la otra (Ctrl+C).`,
    );
    process.exit(1);
  })
  .listen(PUERTO, 'localhost', () => {
    console.log(`Mis Compras: http://localhost:${PUERTO}  (Ctrl+C para parar)`);
  });
