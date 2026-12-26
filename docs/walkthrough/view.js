(() => {
  const video = document.getElementById('video');
  const status = document.getElementById('status');
  const chapters = [...document.querySelectorAll('[data-sec]')];
  let pending,
    blobURL,
    lastRequest = 0;
  function ready() {
    if (video.readyState >= 1) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        video.removeEventListener('loadedmetadata', ok);
        video.removeEventListener('error', fail);
      };
      function ok() {
        cleanup();
        resolve();
      }
      function fail() {
        cleanup();
        reject(new Error('Video unavailable'));
      }
      video.addEventListener('loadedmetadata', ok);
      video.addEventListener('error', fail);
    });
  }
  async function localCopy() {
    // Some static hosts stream the MP4 but don't serve byte ranges.
    const response = await fetch('walkthrough.mp4', { mode: 'same-origin', credentials: 'omit' });
    if (!response.ok) throw new Error('Recording unavailable');
    blobURL = URL.createObjectURL(await response.blob());
    video.src = blobURL;
    await ready();
  }
  async function jump(second) {
    const ticket = ++lastRequest;
    const when = Number(second);
    try {
      await ready();
      if (
        when > 0 &&
        (!video.seekable.length || video.seekable.end(video.seekable.length - 1) < when) &&
        /^https?:$/.test(location.protocol)
      ) {
        pending ??= localCopy().catch((err) => {
          pending = undefined;
          throw err;
        });
        await pending;
      }
      if (ticket !== lastRequest) return;
      video.currentTime = when;
      await video.play();
      status.textContent = '';
    } catch {
      status.textContent = 'Use the play button to start this chapter or download the MP4.';
    }
  }
  addEventListener('pagehide', (event) => {
    if (blobURL && !event.persisted) URL.revokeObjectURL(blobURL);
  });
  for (const chapter of chapters)
    chapter.addEventListener('click', () => jump(chapter.dataset.sec));
  video.addEventListener('timeupdate', () => {
    const active = chapters.filter((b) => Number(b.dataset.sec) <= video.currentTime).pop();
    for (const b of chapters) {
      if (b === active) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    }
  });
  for (const button of document.querySelectorAll('[data-seek]')) {
    button.addEventListener('click', () => {
      video.scrollIntoView({ block: 'center' });
      video.focus({ preventScroll: true });
      jump(button.dataset.seek);
    });
  }
  for (const button of document.querySelectorAll('[data-copy]')) {
    button.addEventListener('click', async () => {
      const field = document.getElementById(button.dataset.copy);
      try {
        await navigator.clipboard.writeText(field.textContent);
        button.textContent = 'Copied';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(field);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        button.textContent = 'Text selected. Copy manually.';
      }
      setTimeout(() => (button.textContent = 'Copy prompt'), 2800);
    });
  }
  document.querySelector('details').open = true;
  const openFromHash = () => {
    const target = document.getElementById(location.hash.slice(1));
    if (target?.tagName === 'DETAILS') target.open = true;
  };
  openFromHash();
  addEventListener('hashchange', openFromHash);
})();
