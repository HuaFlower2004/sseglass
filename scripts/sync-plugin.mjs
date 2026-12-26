// The two host catalogs intentionally live in this repository. Keep them in
// sync with the portable package and relative to the same install root.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const pkg = json('package.json');
const meta = json('agent/product.json');
const standard = {
  name: pkg.name,
  version: pkg.version,
  description: pkg.description,
  author: { name: 'HuaFlower2004', url: 'https://github.com/HuaFlower2004' },
  homepage: pkg.homepage,
  repository: 'https://github.com/HuaFlower2004/' + pkg.name,
  license: pkg.license,
  keywords: pkg.keywords,
};
const market = 'odk-' + pkg.name;
const ui = {
  displayName: meta.title,
  shortDescription: meta.short,
  longDescription: meta.listing,
  developerName: standard.author.name,
  category: 'Developer Tools',
  capabilities: ['Read'],
  websiteURL: pkg.homepage,
  privacyPolicyURL: pkg.homepage + 'privacy/',
  supportURL: pkg.homepage + 'support/',
  termsOfServiceURL: pkg.homepage + 'terms/',
  defaultPrompt: [meta.en, meta.zh],
  brandColor: meta.color,
  logo: './assets/icon.png',
  composerIcon: './assets/icon.png',
  screenshots: ['./docs/' + meta.shot],
};
if (!ui.shortDescription.trim() || ui.shortDescription.length > 30 || ui.displayName.length > 30)
  throw Error('Listing names and subtitles must fit within 30 characters.');
if (ui.defaultPrompt.some((text) => text.length > 128))
  throw Error('A starter prompt exceeds 128 characters.');
const server = pkg.name + '-tools';
const schema = 'https://agent-plugins.org/schemas/1.0.0/';
const file = (name, data) => {
  const value = JSON.stringify(data, null, 2) + '\n';
  if (process.argv.includes('--check')) {
    if (readFileSync(name, 'utf8').replaceAll('\r\n', '\n') !== value)
      throw Error('Regenerate ' + name + ' with npm run plugin:sync');
  } else {
    mkdirSync(dirname(name), { recursive: true });
    writeFileSync(name, value);
  }
};
file('plugin.json', {
  $schema: schema + 'plugin.schema.json',
  ...standard,
  extensions: { 'com.openai': { interface: ui } },
});
file('mcp.json', {
  $schema: schema + 'mcp.schema.json',
  mcpServers: {
    [server]: { type: 'stdio', command: 'node', args: ['./agent/server.mjs'], cwd: './' },
  },
});
file('.codex-plugin/plugin.json', {
  ...standard,
  skills: './skills/',
  mcpServers: './mcp.json',
  interface: ui,
});
file('.agents/plugins/marketplace.json', {
  name: market,
  interface: { displayName: meta.title + ' · OpenDevKit' },
  plugins: [
    {
      name: pkg.name,
      source: { source: 'local', path: './plugins/' + pkg.name },
      policy: { installation: 'AVAILABLE', authentication: 'ON_INSTALL' },
      category: 'Developer Tools',
    },
  ],
});
file('.claude-plugin/plugin.json', {
  ...standard,
  icon: './assets/icon.png',
  documentationUrl: pkg.homepage,
  supportUrl: ui.supportURL,
  privacyPolicyUrl: ui.privacyPolicyURL,
  mcpServers: { [server]: { command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/agent/server.mjs'] } },
});
file('.claude-plugin/marketplace.json', {
  name: market,
  owner: { name: standard.author.name },
  metadata: { description: pkg.description },
  plugins: [
    {
      name: pkg.name,
      source: './plugins/' + pkg.name,
      description: pkg.description,
      category: 'development',
    },
  ],
});

// Install only the audited runtime. Marketplace clients copy the entire source
// directory, so the target must never be the contributor's working tree.
const target = 'plugins/' + pkg.name;
const entries = new Set([
  'cli.js',
  'plugin.json',
  'mcp.json',
  'LICENSE',
  'PRIVACY.md',
  'assets/icon.png',
  'assets/icon.svg',
  'agent/product.json',
  'agent/server.mjs',
  'agent/schema.mjs',
  'agent/tools.mjs',
  '.claude-plugin/plugin.json',
  '.codex-plugin/plugin.json',
  'docs/index.html',
  'docs/' + meta.shot,
  'skills/' + meta.skill + '/SKILL.md',
  'skills/' + meta.skill + '/agents/openai.yaml',
  ...meta.runtime.map((part) => 'src/' + part),
]);
const write = (rel, buf) => {
  const file = target + '/' + rel;
  if (process.argv.includes('--check')) {
    if (!readFileSync(file).equals(buf)) throw Error('Plugin package is stale: ' + file);
  } else {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, buf);
  }
};
for (const rel of entries) {
  const raw = readFileSync(rel);
  write(
    rel,
    rel.endsWith('.png') ? raw : Buffer.from(raw.toString('utf8').replaceAll('\r\n', '\n')),
  );
}
write(
  'package.json',
  Buffer.from(
    JSON.stringify(
      {
        name: pkg.name,
        version: pkg.version,
        private: true,
        type: 'module',
        engines: pkg.engines,
        license: 'MIT',
      },
      null,
      2,
    ) + '\n',
  ),
);
const intro = [
  '# ' + meta.title + ' for Codex and Claude Code',
  '',
  meta.listing,
  '',
  meta.quickstart,
  '',
  'The plugin provides a skill, local MCP tools and a bundled CLI. Node.js 20 or newer must be available on PATH. There is no package installation step, no background hook and no account sign-in at startup.',
  '',
  'Try asking “' +
    meta.en +
    '” in an enabled session. For Claude Code, use `/' +
    pkg.name +
    ':' +
    meta.skill +
    '`. In Codex, select the plugin skill from the skills menu.',
  '',
  'Inspect a [recorded walkthrough](' +
    pkg.homepage +
    'walkthrough/) or open the static demo to try a synthetic example.',
  '',
  'The tools work locally. Your host may send arguments and results to its service. Remove sensitive data before sharing inputs. [Support](' +
    ui.supportURL +
    ') · [Software terms](' +
    ui.termsOfServiceURL +
    ')',
  '',
  '[Source and full documentation](' +
    standard.repository +
    ') · [Offline studio](docs/index.html) · [Privacy](PRIVACY.md)',
  '',
  '```text',
  '/plugin install ' + pkg.name + ' --marketplace HuaFlower2004/' + pkg.name,
  '```',
  '',
].join('\n');
write('README.md', Buffer.from(intro));
const expected = new Set([...entries, 'README.md', 'package.json']);
function verifyDirectory(rel = '') {
  for (const item of readdirSync(target + '/' + rel, { withFileTypes: true })) {
    const name = rel + item.name;
    if (item.isDirectory()) verifyDirectory(name + '/');
    else if (!item.isFile() || !expected.has(name))
      throw Error('Unexpected plugin package file: ' + name);
  }
}
verifyDirectory();
