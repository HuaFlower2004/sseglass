const $ = (id) => document.getElementById(id);
let zh = (new URLSearchParams(location.search).get('lang') || navigator.language).startsWith('zh');
const tr = (a, b) => (zh ? b : a);
const el = (tag, text, cls = '') => {
  const item = document.createElement(tag);
  item.textContent = text;
  item.className = cls;
  return item;
};
const color = (e) =>
  /tool|function|json_delta/.test(e.kind + ' ' + e.body?.delta?.type)
    ? '#ffc575'
    : /error|incomplete|failed/.test(e.kind) || e.body == null
      ? '#ff8b87'
      : /text|delta|chat\./.test(e.kind)
        ? '#77dafa'
        : /stop|completed|DONE/.test(e.kind)
          ? '#74dfb0'
          : '#b3a5ff';
let current,
  replay,
  baseline,
  pinnedTitle,
  comparison,
  metrics,
  full,
  step = 0,
  timer = null,
  active = false;
let category = '';
const kindOf = (e) =>
  ({ '#ffc575': 'tool', '#77dafa': 'text', '#74dfb0': 'end' })[color(e)] || 'other';
function inFilter(e) {
  return (
    (!category || kindOf(e) === category) &&
    e.kind.toLowerCase().includes($('find').value.toLowerCase().trim())
  );
}
function setCategory(cat) {
  category = cat;
  for (const b of $('kinds').children)
    b.setAttribute('aria-pressed', String(b.dataset.kind === cat));
}
for (const b of $('kinds').children)
  b.onclick = () => {
    setCategory(category === b.dataset.kind ? '' : b.dataset.kind);
    $('find').value = '';
    stop();
    renderFrame(step);
  };
function argsPreview(call) {
  const raw = call.valid ? JSON.stringify(call.arguments, null, 2) : call.raw || '…';
  const pre = el('pre', '');
  if (!call.valid || raw.length > 30000) {
    pre.textContent = raw;
    return pre;
  }
  for (const line of raw.split('\n')) {
    const match = /^(\s*)("(?:\\.|[^"\\])*")(:\s*)(.*)$/.exec(line);
    if (match) pre.append(match[1], el('b', match[2]), match[3], el('span', match[4]));
    else pre.append(line);
    pre.append('\n');
  }
  pre.lastChild?.remove();
  return pre;
}
const ms = (value) => (value == null ? '—' : Number(value.toFixed(1)) + ' ms');
function stop() {
  clearTimeout(timer);
  timer = null;
  active = false;
  $('play').textContent = '▶';
}
function openStream(name, raw) {
  stop();
  const parsed = parseCapture(raw);
  replay = createReplay(parsed);
  const result = replay.read();
  metrics = timeline(parsed);
  $('find').value = '';
  setCategory('');
  current = parsed;
  full = result;
  updateComparison();
  $('notice').hidden = true;
  $('filename').textContent = name;
  $('seek').max = current.events.length;
  $('rail').replaceChildren();
  const bins = Math.min(48, current.events.length);
  const biggest = current.events.reduce((n, e) => Math.max(e.bytes, n), 1);
  for (let i = 0; i < bins; i++) {
    const end = Math.ceil(((i + 1) * current.events.length) / bins);
    const item = current.events[end - 1];
    const bar = el('button', '');
    bar.style.setProperty('--event', color(item));
    bar.style.height = 9 + 38 * Math.sqrt(item.bytes / biggest) + 'px';
    bar.title = '#' + end + ' · ' + item.kind;
    bar.setAttribute('aria-label', bar.title);
    bar.dataset.end = end;
    bar.onclick = () => seek(end);
    $('rail').append(bar);
  }
  seek(current.events.length);
}
function seek(n) {
  stop();
  renderFrame(n);
}
function renderFrame(n) {
  step = Math.max(1, Math.min(n, current.events.length));
  const result = step === current.events.length ? full : replay.read(step);
  const selected = current.events[step - 1];
  $('seek').value = step;
  $('time').textContent = selected.at == null ? '#' + step : ms(selected.at);
  $('count').textContent = step + ' / ' + current.events.length;
  $('first').textContent = ms(result.firstTextMs);
  $('gap').textContent = ms(result.largestGapMs);
  $('format').textContent = full.format;
  $('status').textContent = {
    complete: tr('Complete', '完整'),
    replaying: tr('Replay', '回放'),
    check: tr('Inspect', '需检查'),
    error: tr('Error', '错误'),
  }[result.status];
  $('status').className =
    result.status === 'complete' ? 'good' : result.status === 'replaying' ? '' : 'bad';
  let head = false;
  for (const bar of $('rail').children) {
    bar.classList.toggle('active', +bar.dataset.end <= step);
    bar.classList.toggle('current-step', !head && +bar.dataset.end >= step);
    if (+bar.dataset.end >= step) head = true;
  }
  const feed = $('feed');
  const needle = (category ? category + '|' : '') + $('find').value.trim().toLowerCase();
  const filtered = needle ? current.events.filter(inFilter) : current.events;
  const cursor = needle ? filtered.findIndex((e) => e.number >= step) : step - 1;
  const start = Math.max(
    0,
    Math.min((cursor === -1 ? filtered.length : cursor) - 59, filtered.length - 120),
  );
  if (
    feed.dataset.search !== needle ||
    feed.dataset.start !== String(start) ||
    feed.dataset.name !== $('filename').textContent ||
    feed.dataset.len !== String(current.bytes)
  ) {
    feed.replaceChildren();
    feed.dataset.search = needle;
    feed.dataset.start = start;
    feed.dataset.name = $('filename').textContent;
    feed.dataset.len = current.bytes;
    for (const e of filtered.slice(start, start + 120)) {
      const button = el('button', '', 'entry');
      button.dataset.number = e.number;
      button.style.setProperty('--event', color(e));
      button.title = e.kind;
      button.append(
        el('span', String(e.number).padStart(2, '0')),
        el('i', ''),
        el('b', e.kind),
        el('span', ms(e.at)),
      );
      button.onclick = () => seek(e.number);
      feed.append(button);
    }
  }
  for (const btn of feed.children) {
    const i = Number(btn.dataset.number);
    btn.classList.toggle('active', step === i);
    btn.classList.toggle('dim', step < i);
    if (step === i) {
      const bounds = feed.getBoundingClientRect(),
        row = btn.getBoundingClientRect();
      if (row.bottom > bounds.bottom || row.top < bounds.top)
        feed.scrollTop += row.top - bounds.top - feed.clientHeight / 2;
    }
  }
  $('shown').textContent = needle
    ? filtered.length + ' / ' + current.events.length
    : current.events.length > 120
      ? start + 1 + '–' + (start + feed.children.length)
      : current.bytes + ' B';
  const panel = $('result');
  panel.replaceChildren();
  for (const issue of result.issues.slice(0, 25)) {
    const button = el('button', '#' + issue.number + ' · ' + issue.code, 'issue');
    button.onclick = () => {
      seek(issue.number);
      showRaw();
    };
    panel.append(button);
  }
  panel.append(
    el(
      'div',
      tr('Assistant text', '回答文本') + ' · ' + result.characters + tr(' chars', ' 字符'),
      'subtitle',
    ),
  );
  if (!result.outputs.length) panel.append(el('p', '—', 'answer'));
  for (const o of result.outputs) panel.append(el('div', o.text, 'answer'));
  panel.append(el('div', tr('Tool calls', '工具调用') + ' · ' + result.calls.length, 'subtitle'));
  for (const call of result.calls) {
    const block = el('div', '', 'tool'),
      heading = el('div', '', 'subtitle');
    heading.append(
      el('b', call.name || tr('Unnamed', '未命名')),
      el(
        'span',
        call.valid ? tr('Valid JSON', '有效 JSON') : tr('Partial / invalid', '未完整 / 无效'),
        call.valid ? 'good' : 'bad',
      ),
    );
    block.append(heading, argsPreview(call));
    panel.append(block);
  }
}
function play() {
  if (active) return stop();
  active = true;
  $('play').textContent = 'Ⅱ';
  if (step === current.events.length) renderFrame(1);
  const stride = Math.max(1, Math.ceil(current.events.length / 500));
  function advance() {
    if (step >= current.events.length) return stop();
    const next = Math.min(current.events.length, step + stride);
    const a = current.events[step - 1].at,
      b = current.events[next - 1].at;
    const delay = a === null || b === null ? 220 : Math.max(50, Math.min(1800, b - a));
    timer = setTimeout(
      () => {
        renderFrame(next);
        advance();
      },
      delay / Number($('speed').value),
    );
  }
  advance();
}
function showRaw() {
  const e = current.events[step - 1];
  $('eventname').textContent = '#' + e.number + ' · ' + e.kind;
  $('payload').textContent = e.invalidSource ?? JSON.stringify(e.body, null, 2);
  $('details').showModal();
}
function load(name, raw) {
  $('feed').dataset.name = '';
  openStream(name, raw);
}
$('raw').onclick = showRaw;
$('find').oninput = () => {
  setCategory('');
  stop();
  renderFrame(step);
};
$('find').onkeydown = (e) => {
  if (e.key !== 'Enter') return;
  const matches = current.events.filter(inFilter);
  const next = matches.find((m) => m.number > step) || matches[0];
  if (next) seek(next.number);
};
function updateComparison() {
  $('jump').disabled = !full.issues.length;
  $('slow').disabled = !metrics.largest;
  $('percentiles').textContent =
    'p50 ' +
    ms(metrics.p50Ms) +
    ' · p95 ' +
    ms(metrics.p95Ms) +
    ' · ' +
    tr('First tool ', '首次工具 ') +
    ms(full.firstToolMs);
  $('removePin').hidden = !baseline;
  $('comparison').hidden = !baseline;
  $('pinned').textContent = baseline
    ? tr('Baseline · ', '基准 · ') + pinnedTitle
    : tr('Pin a stream, then open a second capture.', '先固定当前流，再打开另一份录制。');
  comparison = baseline ? compareStreams(baseline, current) : null;
  $('comparison').replaceChildren();
  if (!comparison) return;
  const c = comparison;
  const delta = (x) => (x === null ? '—' : (x > 0 ? '+' : '') + ms(x));
  const cells = [
    [tr('First text Δ', '首段文本差'), delta(c.firstTextDeltaMs)],
    [tr('Longest gap Δ', '最长间隔差'), delta(c.largestGapDeltaMs)],
    [tr('Tool changes', '工具变化数'), String(c.toolChanges.length)],
    [tr('Output', '输出'), c.textEqual ? tr('Same', '一致') : tr('Changed', '不同')],
    [tr('First type change', '首个类型差异'), c.firstDivergence ? '#' + c.firstDivergence : '—'],
  ];
  for (const [title, value] of cells) {
    const box = el('div', '');
    box.append(el('small', title), el('strong', value));
    $('comparison').append(box);
  }
  if (c.newIssues.length)
    $('comparison').append(
      el('p', tr('New issues: ', '新增问题 ') + c.newIssues.join(' · '), 'bad'),
    );
  if (c.toolChanges.length)
    $('comparison').append(
      el(
        'p',
        c.toolChanges
          .slice(0, 12)
          .map((change) => '#' + (change.index + 1) + ' ' + change.kind)
          .join(' · '),
      ),
    );
}
$('pin').onclick = () => {
  baseline = current;
  pinnedTitle = $('filename').textContent;
  updateComparison();
};
$('removePin').onclick = () => {
  baseline = null;
  updateComparison();
};
$('baselineFile').onclick = () => $('reference').click();
$('reference').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    if (file.size > limits.bytes) throw Error('File exceeds 8 MB.');
    const value = parseCapture(await file.text());
    reconstruct(value);
    baseline = value;
    pinnedTitle = file.name;
    updateComparison();
  } catch (error) {
    $('notice').hidden = false;
    $('notice').textContent = error.message;
  }
};
$('slow').onclick = () => {
  if (metrics.largest) {
    $('find').value = '';
    setCategory('');
    seek(metrics.largest.number);
  }
};
$('jump').onclick = () => {
  const issue = full.issues.find((i) => i.number > step) || full.issues[0];
  if (issue) {
    $('find').value = '';
    setCategory('');
    seek(issue.number);
    $('notice').hidden = false;
    $('notice').textContent = '#' + issue.number + ' · ' + issue.code;
  }
};
$('play').onclick = play;
$('seek').oninput = (e) => seek(+e.target.value);
$('samples').onchange = (e) => load(e.target.value, examples[e.target.value]);
$('paste').onclick = () => {
  stop();
  $('input').value = '';
  $('error').textContent = '';
  $('editor').showModal();
};
$('load').onclick = () => {
  try {
    load('stream.sse', $('input').value);
    $('samples').value = 'mine';
    $('editor').close();
  } catch (e) {
    $('error').textContent = e.message;
  }
};
$('editor').onclose = () => {
  $('input').value = '';
};
$('open').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = '';
  try {
    if (file.size > limits.bytes) throw Error('File exceeds 8 MB.');
    load(file.name, await file.text());
    $('samples').value = 'mine';
  } catch (e) {
    $('notice').hidden = false;
    $('notice').textContent = e.message;
  }
};
$('report').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify({ ...summary(full), timing: metrics, comparison }, null, 2) + '\n'], {
      type: 'application/json',
    }),
  );
  a.download = 'stream-diagnostics.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
};
function translate() {
  document.documentElement.lang = zh ? 'zh-CN' : 'en';
  for (const node of document.querySelectorAll('[data-zh]')) {
    node.dataset.en ??= node.textContent;
    node.textContent = tr(node.dataset.en, node.dataset.zh);
  }
  $('lang').textContent = tr('中文', 'EN');
  $('find').placeholder = tr('Filter type…', '筛选事件…');
  if (current) updateComparison();
}
$('lang').onclick = () => {
  zh = !zh;
  translate();
  renderFrame(step);
};
document.addEventListener('keydown', (e) => {
  if (
    !current ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    document.querySelector('dialog[open]') ||
    e.target.closest('input,textarea,select,button')
  )
    return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    seek(step + (e.key === 'ArrowLeft' ? -1 : 1));
  }
});
window.addEventListener('dragover', (e) => {
  if (e.dataTransfer.types.includes('Files')) {
    e.preventDefault();
    $('dropZone').hidden = false;
  }
});
window.addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) $('dropZone').hidden = true;
});
window.addEventListener('drop', async (e) => {
  if (!e.dataTransfer.files.length) return;
  e.preventDefault();
  $('dropZone').hidden = true;
  try {
    const f = e.dataTransfer.files[0];
    if (f.size > limits.bytes) throw Error('File exceeds 8 MB.');
    load(f.name, await f.text());
    $('samples').value = 'mine';
  } catch (error) {
    $('notice').hidden = false;
    $('notice').textContent = error.message;
  }
});
translate();
const saved = $('capture');
if (saved) {
  load('capture.sse', JSON.parse(saved.textContent));
  $('samples').value = 'mine';
} else load('branches.jsonl', examples['branches.jsonl']);
