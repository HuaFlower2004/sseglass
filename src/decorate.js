// Inline the install guide and visual system for file://, GitHub Pages and
// generated local reports. All inputs are shipped assets, never user data.
import { readFileSync } from 'node:fs';
const read = (file) =>
  readFileSync(new URL(file, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
export function decorate(source) {
  const { name, version } = JSON.parse(read('../plugin.json'));
  const meta = JSON.parse(read('../agent/product.json'));
  const icon = read('../assets/icon.svg').trim();
  const night = ['quotachime', 'sseglass', 'hunkflip'].includes(name);
  const initial = night ? 'night' : 'day';
  const iconURL = 'data:image/svg+xml,' + encodeURIComponent(icon);
  const config = JSON.stringify({ name, version, initial, ...meta });
  const panel = read('plugin-ui.js').replace(/\/\* config \*\/\s*null/, () => config);
  const code = '<script type="module">' + panel.replace(/<\/script/gi, '<\\/script') + '</script>';
  const style = '<style>' + read('plugin-ui.css') + '\n' + read('polish.css') + '</style>';
  const nav = `<div id="odk-controls">
 <button type="button" id="odk-find" aria-label="Command menu" aria-keyshortcuts="Control+k Meta+k">
  <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 5 5"/></svg><kbd>Ctrl K</kbd></button>
 <button type="button" id="odk-theme" aria-label="Change appearance"></button>
 <button type="button" id="odk-install" aria-haspopup="dialog">
   <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v5m6-5v5M6 9h12v3a6 6 0 0 1-12 0V9zm6 9v3"/></svg><span>Install plugin</span>
 </button></div>`;
  const title = `<link rel="icon" href="${iconURL}"><meta name="theme-color" content="${meta.color}">`;
  let page = source
    .replace('</head>', () => title + style + '</head>')
    .replace(
      '<body>',
      () => '<body class="odk-ui" data-theme="' + initial + '" data-product="' + name + '">',
    )
    .replace(/(<button\b[^>]*id="lang"[^>]*>)/, (tag) => nav + tag)
    .replace(
      /(<div class="(?:brand|logo)">)\s*<svg[^>]*>[\s\S]*?<\/svg>/,
      (_, tag) =>
        tag + '<img class="odk-icon" alt="" width="35" height="35" src="' + iconURL + '">',
    );
  if (!page.includes('img-src '))
    page = page.replace("base-uri 'none'", "img-src data:; base-uri 'none'");
  const end = page.lastIndexOf('</body>');
  if (end < 0 || !page.includes('id="odk-install"') || !page.includes('class="odk-icon"'))
    throw Error('Missing interface anchor.');
  return page.slice(0, end) + code + page.slice(end);
}
