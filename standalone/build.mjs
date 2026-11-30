// Builds dist/marsad.html: one file with all the app's JavaScript and CSS inside it.
// Run: node standalone/build.mjs
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
// --pwa: also write www/ (index.html + manifest + service worker + icons) for GitHub Pages and the Android app.
const pwa = process.argv.includes('--pwa');
const dist = join(root, 'dist');
mkdirSync(dist, { recursive: true });

const js = await build({
  entryPoints: [join(here, 'main.tsx')],
  bundle: true,
  minify: true,
  write: false,
  format: 'iife',
  target: 'es2020',
  jsx: 'automatic',
  tsconfig: join(root, 'tsconfig.json'),
  alias: { 'next/dynamic': join(here, 'shims/next-dynamic.tsx'), 'next/navigation': join(here, 'shims/next-navigation.ts') },
  define: {
    'process.env.NODE_ENV': '"production"',
    'process.env.NEXT_PUBLIC_STATIC_PREVIEW': '"1"',
    'process.env.NEXT_PUBLIC_PWA': pwa ? '"1"' : '"0"',
    'process.env.TWELVEDATA_API_KEY': 'undefined',
  },
  logLevel: 'warning',
});

execFileSync(join(root, 'node_modules/.bin/tailwindcss'), ['-i', join(root, 'src/app/globals.css'), '-o', join(dist, 'app.css'), '--minify'], { cwd: root, stdio: 'inherit' });
const css = readFileSync(join(dist, 'app.css'), 'utf8');
const code = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');

const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl" class="js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#070a10">
<title>Marsad</title>${pwa ? `
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon-192.png">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Marsad">
<meta name="apple-mobile-web-app-status-bar-style" content="black">` : ''}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Rubik:wght@400;500;600;700;800&display=swap">
<style>${css}</style>
</head>
<body class="min-h-screen bg-ink text-text">
<div id="root"></div>
<script>${code}</script>
</body>
</html>
`;
writeFileSync(join(dist, 'marsad.html'), html);
console.log(`dist/marsad.html  ${(html.length / 1024).toFixed(0)} KB`);

if (pwa) {
  const www = join(root, 'www');
  mkdirSync(www, { recursive: true });
  writeFileSync(join(www, 'index.html'), html);
  for (const f of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png']) copyFileSync(join(root, 'public', f), join(www, f));
  writeFileSync(join(www, 'manifest.webmanifest'), JSON.stringify({
    id: './', name: 'Marsad – Market analysis', short_name: 'Marsad',
    description: 'Stocks, forex, gold and commodities analysed on five fixed strategies. EN / عربي / עברית',
    start_url: './?app=1', scope: './', display: 'standalone', orientation: 'portrait',
    background_color: '#070a10', theme_color: '#070a10', categories: ['finance', 'business'],
    icons: [
      { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }, null, 2));
  const version = Date.now().toString(36);
  writeFileSync(join(www, 'sw.js'), `// Marsad service worker: network first, cached copy when offline.
const CACHE = 'marsad-${version}';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r).then((res) => { if (res.ok) caches.open(CACHE).then((c) => c.put(r, res.clone())); return res; })
    .catch(() => caches.match(r, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html'))));
});
`);
  console.log('www/ ready (index.html, manifest, sw.js, icons)');
}
