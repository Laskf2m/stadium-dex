// Gera logo e ícones a partir do emblema em pixel art (node scripts/make-icons.mjs).
//   public/icons/logo.svg          emblema (usado no cabeçalho do app)
//   public/icons/*.png             ícones do PWA, apple-touch e favicon
//   public/logo.png                logotipo horizontal, fundo escuro
//   public/logo-transparent.png    logotipo horizontal, fundo transparente
//   public/logo-square.png         emblema 1024x1024 (perfil, loja)
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { emblemSvg } from './logo-sprite.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright'); // pré-instalado no ambiente
const out = (p) => new URL(`../public/${p}`, import.meta.url);
const font = (await readFile(require.resolve('@fontsource/press-start-2p/files/press-start-2p-latin-400-normal.woff2'))).toString('base64');

const NIGHT = '#1a1c2c';
const NAVY = '#29366f';

await writeFile(out('icons/logo.svg'), emblemSvg(32, 0));

const browser = await chromium.launch();
const page = await browser.newPage();
async function shot(file, w, h, html, transparent = false) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(
    `<html><head><style>@font-face{font-family:P;src:url(data:font/woff2;base64,${font})}
     body{margin:0;width:${w}px;height:${h}px;overflow:hidden;background:${transparent ? 'transparent' : NIGHT}}</style></head>
     <body>${html}</body></html>`,
  );
  await page.evaluate(() => document.fonts.ready);
  await writeFile(out(file), await page.screenshot({ omitBackground: transparent }));
}

// ícones: emblema sobre azul-noite; o maskable tem margem maior (zona segura do Android)
for (const [name, size, pad, bg] of [
  ['icons/icon-192.png', 192, 16, NAVY],
  ['icons/icon-512.png', 512, 40, NAVY],
  ['icons/icon-maskable-512.png', 512, 104, NAVY],
  ['icons/apple-touch-icon.png', 180, 14, NAVY],
  ['icons/favicon.png', 64, 0, null],
  ['logo-square.png', 1024, 96, NAVY],
]) {
  await shot(name, size, size, emblemSvg(size, pad, bg), !bg);
}

// logotipo horizontal: emblema + "STADIUM DEX" com sombra dura, como no cabeçalho do app
const lockup = (scanlines) => `
  <div style="position:absolute;inset:0;display:flex;align-items:center;gap:56px;padding:0 72px;
    ${scanlines ? 'background-image:repeating-linear-gradient(0deg,rgba(255,255,255,.035) 0 4px,transparent 4px 12px)' : ''}">
    ${emblemSvg(416, 0)}
    <div>
      <div style="font-family:P;font-size:104px;line-height:1.2;color:#ffcd75;text-shadow:10px 10px 0 #b13e53">STADIUM<br>DEX</div>
      <div style="font-family:P;font-size:26px;line-height:1.6;color:#73eff7;margin-top:34px;letter-spacing:2px">
        ÁLBUM DE ESTÁDIOS<br><span style="color:#a7f070">COLE · REGISTRE · COLECIONE</span></div>
    </div>
  </div>`;
await shot('logo.png', 1600, 560, lockup(true));
await shot('logo-transparent.png', 1600, 560, lockup(false), true);

await browser.close();
console.log('logo e ícones gerados');
