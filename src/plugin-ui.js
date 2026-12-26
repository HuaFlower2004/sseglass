// Only the selected color scheme is remembered. Install commands are text.
(() => {
  const product = /* config */ null;
  const { name, version, initial, title, skill } = product;
  const by = (id) => document.getElementById(id);
  const cn = () => document.documentElement.lang.startsWith('zh');
  const say = (en, zh) => (cn() ? zh : en);
  const make = (tag, txt, cls) => {
    const el = document.createElement(tag);
    if (txt != null) el.textContent = txt;
    if (cls) el.className = cls;
    return el;
  };
  const github = 'https://github.com/HuaFlower2004/' + name;
  const packageKey = name + '@odk-' + name;
  const url = new URL(location.href);
  const query = url.searchParams;
  let host = 'codex';
  const appearance = by('odk-theme');
  const key = 'opendevkit.appearance.' + name;
  const valid = (theme) => theme === 'night' || theme === 'day';
  function setTheme(theme, persist) {
    if (!valid(theme)) return;
    document.body.classList.add('odk-repaint');
    document.body.dataset.theme = theme;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => document.body.classList.remove('odk-repaint')),
    );
    if (persist)
      try {
        localStorage.setItem(key, theme);
      } catch {}
    const night = theme === 'night';
    const label = night
      ? say('Switch to light mode', '切换浅色外观')
      : say('Switch to dark mode', '切换深色外观');
    appearance.setAttribute('aria-label', label);
    appearance.title = label;
    appearance.innerHTML = night
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5m11-11L19 5"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z"/></svg>';
  }
  function toggle() {
    setTheme(document.body.dataset.theme === 'night' ? 'day' : 'night', true);
  }
  let saved = initial;
  try {
    saved = localStorage.getItem(key) || initial;
  } catch {}
  setTheme(valid(query.get('theme')) ? query.get('theme') : saved, false);
  appearance.onclick = toggle;
  if (/Mac|iPhone|iPad/.test(navigator.platform))
    by('odk-find').querySelector('kbd').textContent = '⌘ K';
  function localize() {
    by('odk-install').querySelector('span').textContent = say('Install plugin', '安装插件');
    by('odk-install').setAttribute('aria-label', say('Install plugin', '安装插件'));
    by('odk-install').title = say('Install plugin', '安装插件');
    by('odk-find').title = say('Find a command', '搜索操作');
    by('odk-find').setAttribute('aria-label', by('odk-find').title);
    setTheme(document.body.dataset.theme, false);
  }
  new MutationObserver(localize).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['lang'],
  });
  localize();
  const createDialog = (id) => {
    const d = make('dialog', null, 'odk-dialog');
    d.id = id;
    document.body.append(d);
    d.addEventListener('click', (e) => {
      if (e.target === d) {
        const b = d.getBoundingClientRect();
        if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
          d.close();
      }
    });
    return d;
  };
  const guide = createDialog('odk-guide'),
    palette = createDialog('odk-palette');
  function button(label, fn, cls) {
    const b = make('button', label, cls);
    b.type = 'button';
    b.onclick = fn;
    return b;
  }
  function link(label, path) {
    const a = make('a', label + ' ↗');
    a.href = path;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }
  function heading(d, label) {
    const h = make('h2', label);
    h.id = d.id + '-title';
    d.setAttribute('aria-labelledby', h.id);
    const row = make('div', null, 'odk-title'),
      x = button('×', () => d.close(), 'odk-close');
    x.setAttribute('aria-label', say('Close', '关闭'));
    row.append(h, x);
    return row;
  }
  function command(label, content) {
    const item = make('div', null, 'odk-command'),
      row = make('div', null, 'odk-code');
    const code = make('code', content);
    const copy = button(
      say('Copy', '复制'),
      async () => {
        try {
          await navigator.clipboard.writeText(content);
          copy.textContent = say('Copied', '已复制');
        } catch {
          const range = document.createRange();
          range.selectNodeContents(code);
          getSelection().removeAllRanges();
          getSelection().addRange(range);
          copy.textContent = say('Selected', '已选中');
        }
        setTimeout(() => (copy.textContent = say('Copy', '复制')), 2200);
      },
      'odk-copy',
    );
    copy.setAttribute('aria-label', say('Copy ', '复制') + label);
    row.append(code, copy);
    item.append(make('b', label), row);
    return item;
  }
  function showCommands() {
    const codex = host === 'codex',
      target = by('odk-steps');
    const first = (codex ? 'codex' : 'claude') + ' plugin marketplace add ' + github + '.git';
    const second = (codex ? 'codex plugin add ' : 'claude plugin install ') + packageKey;
    const example =
      (codex ? '$' : '/') + name + ':' + skill + ' ' + (cn() ? product.zh : product.en);
    target.replaceChildren(
      command(say('1   Add the project marketplace', '1   添加项目市场'), first),
      command(say('2   Install this plugin', '2   安装插件'), second),
      command(say('3   Open a new chat and try', '3   打开新会话试用'), example),
    );
    const extra = make('details');
    extra.append(
      make('summary', say('Check or remove the plugin', '验证或卸载插件')),
      command(
        say('Verify', '检查'),
        codex
          ? 'codex plugin list --marketplace odk-' + name
          : 'claude plugin details ' + packageKey,
      ),
      command(
        say('Remove', '卸载'),
        (codex ? 'codex plugin remove ' : 'claude plugin uninstall ') + packageKey,
      ),
    );
    target.append(extra);
    for (const b of guide.querySelectorAll('[data-host]'))
      b.setAttribute('aria-pressed', b.dataset.host === host);
  }
  function install(mode = 'codex') {
    host = mode === 'claude' ? 'claude' : 'codex';
    const mark = by('odk-install').closest('header').querySelector('.odk-icon').cloneNode(true);
    const label = make('div', null, 'odk-name');
    label.append(mark, make('strong', title), make('span', 'v' + version));
    const intro = make(
      'p',
      say(
        'Choose your client. Run the first two commands in a terminal with Node.js 20+ and Git.',
        '选择客户端，在装有 Node.js 20+ 和 Git 的终端中依次运行前两条命令。',
      ),
    );
    const selector = make('div', null, 'odk-hosts');
    for (const [id, title] of [
      ['codex', 'Codex'],
      ['claude', 'Claude Code'],
    ]) {
      const b = button(title, () => {
        host = id;
        showCommands();
      });
      b.dataset.host = id;
      selector.append(b);
    }
    const body = make('div');
    body.id = 'odk-steps';
    const note = make(
      'p',
      say(
        'Independent GitHub marketplace. The host can start a local, read-only MCP process. No automatic hooks. Review the source before installing.',
        '独立 GitHub 插件市场。客户端可启动本机只读 MCP 服务，不会安装自动钩子。安装前请核对源码。',
      ),
      'odk-note',
    );
    const links = make('div', null, 'odk-links');
    links.append(
      link('GitHub', github),
      link(
        say('Offline plugin ZIP', '离线插件包'),
        github + '/releases/download/v' + version + '/' + name + '-plugin-' + version + '.zip',
      ),
      link(
        say('Video and cases', '视频与用例'),
        'https://huaflower2004.github.io/' + name + '/walkthrough/',
      ),
      link(say('Privacy', '隐私说明'), 'https://huaflower2004.github.io/' + name + '/privacy/'),
    );
    guide.replaceChildren(
      heading(guide, say('Install plugin', '安装插件')),
      label,
      intro,
      selector,
      body,
      note,
      links,
    );
    showCommands();
    guide.showModal();
    guide.scrollTop = 0;
    guide.querySelector('[data-host="' + host + '"]').focus({ preventScroll: true });
  }
  by('odk-install').onclick = () => install();
  let index = 0;
  function menu() {
    if (document.querySelector('dialog[open]')) return;
    const input = make('input');
    input.type = 'search';
    input.id = 'odk-search';
    input.placeholder = say('Search commands…', '搜索操作…');
    input.setAttribute('aria-label', input.placeholder);
    const list = make('div', null, 'odk-list');
    const choices = [
      ...product.actions
        .filter(([id]) => {
          const b = by(id);
          return b && !b.disabled && b.getClientRects().length;
        })
        .map(([id, en, zh]) => [say(en, zh), () => by(id).click()]),
      [say('Install in Codex', '安装到 Codex'), () => install('codex')],
      [say('Install in Claude Code', '安装到 Claude Code'), () => install('claude')],
      [say('Toggle light or dark mode', '切换深浅外观'), toggle],
      [say('Switch to Chinese', '切换成英文'), () => by('lang').click()],
    ];
    function choose(i) {
      if (!list.children.length) return;
      index = (i + list.children.length) % list.children.length;
      [...list.children].forEach((b, k) => b.classList.toggle('odk-selected', k === index));
      list.children[index].scrollIntoView({ block: 'nearest' });
    }
    function refresh() {
      list.replaceChildren();
      for (const [label, fn] of choices.filter(([label]) =>
        label.toLowerCase().includes(input.value.toLowerCase().trim()),
      )) {
        const b = button(label, () => {
          palette.close();
          fn();
        });
        b.append(make('span', '↵'));
        list.append(b);
      }
      choose(0);
    }
    input.oninput = refresh;
    input.onkeydown = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        choose(index + (e.key === 'ArrowDown' ? 1 : -1));
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        list.children[index]?.click();
      }
    };
    palette.replaceChildren(heading(palette, say('Quick actions', '快捷操作')), input, list);
    palette.showModal();
    refresh();
    input.focus();
  }
  by('odk-find').onclick = menu;
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !event.altKey) {
      event.preventDefault();
      if (palette.open) palette.close();
      else menu();
    }
  });
  if (['claude', 'codex'].includes(query.get('install'))) install(query.get('install'));
})();
