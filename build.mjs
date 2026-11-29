import { copyFile, cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { renderHome } from './render-home.mjs';

const file = path => new URL(path, import.meta.url);
const [content, template] = await Promise.all([
  readFile(file('content.json'), 'utf8'),
  readFile(file('index.template.html'), 'utf8'),
]);
const html = renderHome(JSON.parse(content), template);

// Pages caches scripts independently. Keep a returning visitor's map, study and
// comparison rules on the same deployment when they refresh a saved replay.
const release = process.env.GITHUB_SHA?.match(/^[a-f0-9]{40}$/)?.[0].slice(0, 12);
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
await Promise.all([
  writeFile(file('dist/index.html'), html),
  copyFile(file('styles.css'), file('dist/styles.css')),
  cp(file('images/'), file('dist/images/'), { recursive: true }),
  cp(file('lab-ui/'), file('dist/lab-ui/'), { recursive: true }),
  buildStudy('drama'),
  buildStudy('advice'),
]);
