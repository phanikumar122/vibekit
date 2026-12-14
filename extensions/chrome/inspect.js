(() => {
  globalThis.vibeKitClose?.();
  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none';
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `<style>
 aside{position:absolute;right:15px;bottom:15px;width:min(360px,calc(100vw - 66px));box-shadow:0 10px 40px #0005;background:#101619;border:1px solid #35433f;border-radius:16px;color:#edf6f0;padding:16px;font:14px/1.45 system-ui;pointer-events:auto;max-height:80vh;overflow:auto}
 strong{color:#65edc4} p{margin:8px 0} button{cursor:pointer;color:#111;border:none;border-radius:8px;background:#65edc4;padding:8px 12px;font:inherit} #close{float:right;padding:2px 8px;color:white;background:#34413e}
 textarea{width:100%;box-sizing:border-box;background:#1a2426;color:white;border:1px solid #4e605b;border-radius:8px;font:13px/1.5 monospace;padding:10px;margin:10px 0;resize:vertical}
 div{position:fixed;pointer-events:none;outline:2px solid #10d9a2;background:#10d9a220}
 </style><div></div><aside><button aria-label="Close inspector" id="close">×</button><strong>VibeKit · Visual Inspector</strong><p>Click an element to inspect it. Esc to close.</p><section hidden><textarea rows="11" aria-label="UI prompt"></textarea><button id="copy">Copy prompt</button> <button id="again">Pick again</button></section></aside>`;
  document.documentElement.append(host);
  const box = shadow.querySelector('div'),
    section = shadow.querySelector('section'),
    area = shadow.querySelector('textarea'),
    info = shadow.querySelector('p');
  function mark(target) {
    const r = target.getBoundingClientRect();
    Object.assign(box.style, {
      top: r.top + 'px',
      left: r.left + 'px',
      width: r.width + 'px',
      height: r.height + 'px',
    });
  }
  function move(e) {
    if (e.target !== host && section.hidden) mark(e.target);
  }
  function choose(e) {
    if (e.target === host || !section.hidden) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const target = e.target,
      css = getComputedStyle(target),
      rect = target.getBoundingClientRect();
    mark(target);
    const selector =
      target.localName +
      (target.id
        ? '#' + CSS.escape(target.id)
        : Array.from(target.classList)
            .slice(0, 3)
            .map((c) => '.' + CSS.escape(c))
            .join(''));
    const dimensions = Math.round(rect.width) + ' × ' + Math.round(rect.height);
    info.textContent = dimensions + ' px · ' + innerWidth + ' px viewport';
    area.value = [
      'Improve ' + selector + ' while keeping its behavior and keyboard access.',
      info.textContent,
      ...[
        'color',
        'background-color',
        'font-family',
        'font-size',
        'font-weight',
        'line-height',
        'padding',
        'margin',
        'gap',
        'border-radius',
        'display',
      ].map((k) => k + ': ' + css.getPropertyValue(k)),
      'Check rendered contrast, spacing and responsive layout. Reuse project tokens and verify the result at narrow and wide widths.',
    ].join('\n');
    section.hidden = false;
    area.focus();
  }
  function key(e) {
    if (e.key === 'Escape') close();
  }
  function close() {
    window.removeEventListener('pointermove', move, true);
    window.removeEventListener('click', choose, true);
    window.removeEventListener('keydown', key, true);
    host.remove();
    delete globalThis.vibeKitClose;
  }
  globalThis.vibeKitClose = close;
  shadow.querySelector('#close').onclick = close;
  shadow.querySelector('#copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(area.value);
      info.textContent = 'Prompt copied';
    } catch {
      area.select();
      info.textContent = 'Press Ctrl+C or ⌘C to copy.';
    }
  };
  shadow.querySelector('#again').onclick = () => {
    section.hidden = true;
    info.textContent = 'Click another element. Esc to close.';
  };
  window.addEventListener('pointermove', move, true);
  window.addEventListener('click', choose, true);
  window.addEventListener('keydown', key, true);
})();
