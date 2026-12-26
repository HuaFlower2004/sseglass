import { decorate } from '../src/decorate.js';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { examples } from '../src/core.js';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const read = (file) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
mkdirSync('docs', { recursive: true });
mkdirSync('examples', { recursive: true });
const code = ['core', 'app']
  .map((name) => read('src/' + name + '.js').replace(/^export /gm, ''))
  .join('\n');
const page = read('src/page.html')
  .replace('/* css */', () => read('src/style.css'))
  .replace('/* js */', () => code.replace(/<\/script/gi, '<\\/script'));
writeFileSync('docs/index.html', decorate(page));
for (const [file, value] of Object.entries(examples))
  writeFileSync(
    'examples/' + file,
    typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n',
  );
