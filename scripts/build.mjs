import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const isWatch = process.argv.includes('--watch');
const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');

function copyStaticAssets() {
  fs.mkdirSync(distDir, { recursive: true });
  fs.copyFileSync(
    path.join(rootDir, 'public', 'manifest.json'),
    path.join(distDir, 'manifest.json')
  );
  fs.copyFileSync(
    path.join(rootDir, 'src', 'ui', 'styles.css'),
    path.join(distDir, 'content.css')
  );
  const iconsSrc = path.join(rootDir, 'public', 'icons');
  const iconsDest = path.join(distDir, 'icons');
  if (fs.existsSync(iconsSrc)) {
    fs.cpSync(iconsSrc, iconsDest, { recursive: true });
  }
}

const buildOptions = {
  entryPoints: [path.join(rootDir, 'src', 'content.ts')],
  bundle: true,
  format: 'iife',
  target: ['chrome114'],
  outfile: path.join(distDir, 'content.js'),
  sourcemap: false,
  minify: !isWatch,
  define: {
    'process.env.NODE_ENV': '"production"',
  },
  logLevel: 'info',
};

copyStaticAssets();

if (isWatch) {
  const ctx = await esbuild.context(buildOptions);
  await ctx.watch();
  console.log('Watching for changes...');
} else {
  await esbuild.build(buildOptions);
  console.log('Extension built to dist/');
}
