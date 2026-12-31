import { build } from 'esbuild';
import { cp, mkdir, rm } from 'node:fs/promises';
await rm('dist', { recursive: true, force: true });
await mkdir('dist/p2p', { recursive: true });
await build({ entryPoints: { main: 'src/main.js', 'p2p/main': 'src/p2p/main.js' }, bundle: true, format: 'esm', target: 'es2022', minify: true, legalComments: 'linked', outdir: 'dist' });
await Promise.all([cp('src/index.html', 'dist/index.html'), cp('src/style.css', 'dist/style.css'), cp('src/p2p/index.html', 'dist/p2p/index.html'), cp('data', 'dist/data', { recursive: true })]);
