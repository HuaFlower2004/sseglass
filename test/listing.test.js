import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
const read = (path) => readFileSync(path, 'utf8');
const load = (path) => JSON.parse(read(path));
const pkg = load('package.json');
const plugin = 'plugins/' + pkg.name + '/';
test('listing links, labels and icons resolve to the intended package', () => {
  const manifest = load(plugin + 'plugin.json');
  const ui = manifest.extensions['com.openai'].interface;
  assert.equal(manifest.version, pkg.version);
  assert.ok(ui.displayName.length <= 30 && ui.shortDescription.length <= 30);
  assert.ok(ui.longDescription.trim().length > 30 && ui.longDescription.length <= 4000);
  assert.equal(ui.websiteURL, pkg.homepage);
  for (const [key, slug] of Object.entries({
    supportURL: 'support',
    privacyPolicyURL: 'privacy',
    termsOfServiceURL: 'terms',
  })) {
    assert.equal(ui[key], pkg.homepage + slug + '/');
    const html = read('docs/' + slug + '/index.html');
    assert.ok(html.includes('HuaFlower2004') && html.includes(ui.displayName));
  }
  for (const file of [ui.logo, ui.composerIcon]) {
    assert.ok(file.startsWith('./assets/') && !file.includes('..'));
    const b = readFileSync(plugin + file);
    assert.equal(b.readUInt32BE(16), b.readUInt32BE(20));
    assert.ok(
      b.readUInt32BE(16) >= 48 && b.readUInt32BE(16) <= 4096 && b.length <= 5 * 1024 * 1024,
    );
  }
  const cases = load('examples/walkthrough.json');
  assert.equal(cases.checks.length, 5);
  assert.equal(cases.boundaries.length, 3);
  // Video assets are distributed from Pages and omitted from the npm package.
  if (existsSync('.git') || existsSync('docs/walkthrough/index.html')) {
    const video = 'docs/walkthrough/';
    const html = read(video + 'index.html');
    assert.equal((html.match(/<details id="case-/g) || []).length, 8);
    assert.ok(read(video + 'captions.vtt').startsWith('WEBVTT'));
    assert.ok(statSync(video + 'walkthrough.mp4').size > 10000);
    for (const entry of cases.checks) assert.ok(html.includes(entry.tool));
  }
});
test('replay five MCP calls and reject three unsupported probes', { timeout: 120000 }, () => {
  const result = JSON.parse(
    execFileSync(process.execPath, [resolve('scripts/walkthrough.mjs'), '--json'], {
      encoding: 'utf8',
      timeout: 110000,
      windowsHide: true,
    }),
  );
  assert.equal(result.name, pkg.name);
  assert.equal(result.version, pkg.version);
  assert.equal(result.outputs.length, 5);
  assert.equal(result.unsupported.length, 3);
  assert.ok(result.unsupported.every((row) => row.code === -32602));
});
