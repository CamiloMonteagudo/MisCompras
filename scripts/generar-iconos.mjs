// Genera los iconos de Mis Compras a partir del logo (SVG): favicon, PWA e iPhone.
// Uso: node scripts/generar-iconos.mjs
import { Resvg } from '@resvg/resvg-js';
import pngToIco from 'png-to-ico';
import { mkdir, writeFile } from 'node:fs/promises';

const COLOR = '#0f8a5f';

/** El símbolo: una cesta de la compra, en blanco (diseñado sobre 512 × 512). */
export const simbolo = `
  <path d="M188 216l52-84M324 216l-52-84" fill="none" stroke="#fff" stroke-width="30" stroke-linecap="round"/>
  <path d="M112 216h288l-34 164H146z" fill="none" stroke="#fff" stroke-width="30" stroke-linejoin="round"/>
  <path d="M212 266v64M300 266v64" stroke="#fff" stroke-width="30" stroke-linecap="round"/>`;

/** Icono con esquinas redondeadas (favicon, Windows, PWA normal). */
const redondeado = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="112" fill="${COLOR}"/>${simbolo}
</svg>`;

/**
 * A sangre, sin esquinas: para iconos que recorta el sistema (Android «maskable», iPhone). El
 * símbolo ya cabe en la zona segura (un círculo del 80 % del lado).
 */
const aSangre = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${COLOR}"/>${simbolo}
</svg>`;

const png = (svg, lado) => new Resvg(svg, { fitTo: { mode: 'width', value: lado } }).render().asPng();

await mkdir('public/iconos', { recursive: true });
await writeFile('public/logo.svg', redondeado);
await writeFile('public/iconos/icono-192.png', png(redondeado, 192));
await writeFile('public/iconos/icono-512.png', png(redondeado, 512));
await writeFile('public/iconos/icono-maskable-512.png', png(aSangre, 512));
await writeFile('public/iconos/apple-touch-icon.png', png(aSangre, 180));
await writeFile('public/favicon.ico', await pngToIco([16, 32, 48].map((l) => png(redondeado, l))));
console.log('Iconos generados.');
