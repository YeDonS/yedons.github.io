import { copyFile, cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { renderHome } from './render-home.mjs';
import { buildPublicCV } from './tools/build-public-cv.mjs';

const file = path => new URL(path, import.meta.url);
const [content, template] = await Promise.all([
  readFile(file('content.json'), 'utf8'),
  readFile(file('index.template.html'), 'utf8'),
]);

// Pages caches scripts independently. Keep a returning visitor's map, study and
// comparison rules on the same deployment when they refresh a saved replay.
const release = process.env.GITHUB_SHA?.match(/^[a-f0-9]{40}$/)?.[0].slice(0, 12);
const homepageTemplate = release
  ? template.replace(/(src|href)="(\.\/[^"]+\.(?:css|js))"/g, `$1="$2?v=${release}"`)
  : template;

const browserBundle = {
  bundle: true, minify: true, format: 'esm', jsx: 'automatic',
  target: 'es2020', define: { 'process.env.NODE_ENV': '"production"' },
  legalComments: 'linked',
};

async function buildShowcase() {
  const fonts = [
    ['@fontsource/instrument-serif', 'instrument-serif-latin-400-normal.woff2'],
    ['@fontsource-variable/instrument-sans', 'instrument-sans-latin-wght-normal.woff2'],
  ];
  await mkdir(file('dist/fonts/'), { recursive: true });
  await Promise.all(fonts.flatMap(([pkg, name]) => [
    copyFile(file('node_modules/' + pkg + '/files/' + name), file('dist/fonts/' + name)),
    copyFile(file('node_modules/' + pkg + '/LICENSE'), file('dist/fonts/' + name + '.LICENSE')),
  ]));
  await Promise.all([
    copyFile(file('showcase/preview.css'), file('dist/project-previews.css')),
    copyFile(file('showcase/React-Bits-LICENSE.txt'), file('dist/React-Bits-LICENSE.txt')),
    build({
      entryPoints: [fileURLToPath(file('home.mjs'))],
      outfile: fileURLToPath(file('dist/project-previews.js')),
      ...browserBundle,
    }),
  ]);
}

async function buildSharedUI() {
  await cp(file('lab-ui/'), file('dist/lab-ui/'), {recursive: true});
  await build({
    ...browserBundle,
    entryPoints: [fileURLToPath(file('lab-ui/study-motion.mjs'))],
    outfile: fileURLToPath(file('dist/lab-ui/study-motion.mjs')),
  });
}

async function buildStudy(study) {
  await cp(file(study + '/'), file('dist/' + study + '/'), { recursive: true });
  if (!release) return;
  const imports = {};
  for (const directory of [study, 'lab-ui']) {
    for (const name of await readdir(file(directory + '/'))) {
      if (!name.endsWith('.mjs')) continue;
      const path = '/' + directory + '/' + name;
      imports[path] = path + '?v=' + release;
    }
  }
  const pages = (await readdir(file(study + '/'))).filter(name => name.endsWith('.html'));
  for (const name of pages) {
    const source = await readFile(file(study + '/' + name), 'utf8');
    const markup = source.replace(/(src|href)="([^"]+\.(?:css|mjs))"/g, `$1="$2?v=${release}"`)
      .replace('<head>', `<head>\n  <script type="importmap">${JSON.stringify({ imports })}</script>`);
    await writeFile(file('dist/' + study + '/' + name), markup);
  }
}

await mkdir(file('dist/'), { recursive: true });
const profile = JSON.parse(content);
await Promise.all([
  writeFile(file('dist/index.html'), renderHome(profile, homepageTemplate)),
  buildPublicCV(profile, file('dist/Jun-Lu-CV.pdf')),
  buildShowcase(),
  copyFile(file('styles.css'), file('dist/styles.css')),
  cp(file('images/'), file('dist/images/'), { recursive: true }),
  buildSharedUI(),
  cp(file('social-world/'), file('dist/social-world/'), { recursive: true }),
  buildStudy('drama'),
  buildStudy('advice'),
]);
