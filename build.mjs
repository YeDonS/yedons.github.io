import { copyFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { renderHome } from './render-home.mjs';

const file = path => new URL(path, import.meta.url);
const [content, template] = await Promise.all([
  readFile(file('content.json'), 'utf8'),
  readFile(file('index.template.html'), 'utf8'),
]);
const html = renderHome(JSON.parse(content), template);

await mkdir(file('dist/'), { recursive: true });
await Promise.all([
  writeFile(file('dist/index.html'), html),
  copyFile(file('styles.css'), file('dist/styles.css')),
  cp(file('images/'), file('dist/images/'), { recursive: true }),
  ...['lab-ui', 'drama', 'advice'].map(dir =>
    cp(file(dir + '/'), file('dist/' + dir + '/'), { recursive: true })),
]);
