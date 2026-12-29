// ==UserScript==
// @name         ChessBrush · Шахматная кисть для Wplace
// @namespace    local.chessbrush.wplace
// @version      1.1.0
// @description  Шахматная кисть с пробелом и прозрачная подсказка по обеим диагоналям. Локальная проба и черновик Wplace.
// @match        https://wplace.live/*
// @grant        none
// @sandbox      raw
// @run-at       document-end
// @noframes
// @updateURL    https://raw.githubusercontent.com/gerv0nta/ChessBrush/main/ChessBrush.meta.js
// @downloadURL  https://raw.githubusercontent.com/gerv0nta/ChessBrush/main/ChessBrush.user.js
// ==/UserScript==

(() => {
  'use strict';
  if (window !== window.top || document.getElementById('chessbrush-wplace')) return;

  // MapLibre uses CSS pixels. One world at zoom 11 contains 2048 tiles of 1000 cells.
  const WORLD = 2048000;
  const MIN_STEP = 2.5;
  const MAX_PREVIEW = 30000;
  const host = document.createElement('div');
  host.id = 'chessbrush-wplace';
  host.style.cssText = 'all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483600;';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      * { box-sizing:border-box; font:inherit; }
      [hidden] {display:none!important}
      canvas {position:absolute;pointer-events:none}
      section {position:absolute;left:50%;transform:translateX(-50%);top:12px;max-width:calc(100vw - 18px);width:max-content;
        color:#f4f7ff;background:#172031f7;border:1px solid #495568;border-radius:16px;
        padding:7px;box-shadow:0 6px 22px #11192d24,0 1px 5px #0f172a18;
        font:500 13px/1.35 "Segoe UI",system-ui,sans-serif;pointer-events:auto;user-select:none;color-scheme:dark;}
      header,nav,#line,.actions {display:flex;align-items:center;gap:4px}
      header {gap:7px;flex-wrap:wrap;justify-content:center}
      button {display:inline-flex;align-items:center;justify-content:center;gap:7px;cursor:pointer;background:transparent;
        border:0;padding:7px 10px;line-height:18px;border-radius:9px;color:#c5cfdf;transition:background .12s}
      button:hover {background:#354256;color:white}
      button:focus-visible {outline:2px solid #72ebce;outline-offset:1px}
      button:disabled {opacity:.45;cursor:default}
      button[aria-pressed=true] {background:#38465d;color:white}
      #try[aria-pressed=true] {background:#90f2d5;color:#10352e;font-weight:650}
      #live[aria-pressed=true],#accept {background:#ffcb80;color:#38250b;font-weight:650}
      nav {background:#0d1524;border-radius:11px;padding:2px;gap:2px}
      #phase {color:white;padding:6px 7px;font-weight:650}
      #phase i {display:block;width:20px;height:20px;border-radius:4px;box-shadow:inset 0 0 0 1px #ffffff38;
        background:repeating-conic-gradient(#84edd0 0 25%,#3a485e 0 50%) 0 0/10px 10px}
      #phase[data-inverse="1"] i {background-position:5px 0}
      #stairs {gap:5px;padding:7px 8px}
      #stairs[aria-pressed=true] {color:#a7fce9;background:#18443f}
      #stairs svg {flex:none}
      #line {margin:5px 4px 0 7px;justify-content:space-between;gap:6px;font-size:12px;min-height:23px}
      #status {max-width:300px;color:#cbd5e1}
      #status[data-warn=true] {color:#ffd392}
      #clear {font-size:12px;padding:3px 6px;color:#9bead6}
      #fold {min-width:28px;padding:5px}
      #warn {width:340px;max-width:calc(100vw - 60px);padding:10px 8px 6px;line-height:1.5;color:#e3eaf3}
      #warn b {color:#ffcb80;font-weight:650}
      .actions {justify-content:flex-end;margin-top:12px}
      section.small {left:auto;right:72px;transform:none;padding:3px;border-radius:12px}
      .small header>:not(#phase),.small #line,.small #warn {display:none}
      .small #phase {padding:6px 8px}
      .small[data-mode="live"] #phase i {filter:hue-rotate(235deg)}
      .small[data-mode="off"] #phase i {filter:grayscale(1)}
    </style>
    <canvas aria-hidden="true"></canvas>
    <section hidden aria-label="Шахматная кисть" title="ChessBrush 1.1.0">
      <header>
        <button id="phase" title="Сдвинуть сетку на одну клетку · Alt+X"><i></i><span>Сетка А</span></button>
        <button id="stairs" title="Диагонали от курсора или сетка 5 × 5 · Alt+L" aria-pressed="true">
          <svg width="15" height="15" viewBox="0 0 15 15" fill="currentColor" aria-hidden="true"><path d="M0 0h3v3H0zM12 0h3v3h-3zM3 3h3v3H3zM9 3h3v3H9zM6 6h3v3H6zM3 9h3v3H3zM9 9h3v3H9zM0 12h3v3H0zM12 12h3v3h-3z"/></svg>Лесенка
        </button>
        <nav aria-label="Режим">
          <button id="off" title="Вернуть обычную кисть Wplace · Alt+Q">Выкл</button>
          <button id="try" title="Проверить узор на локальном слое">Проба</button>
          <button id="live" title="Добавлять клетки в черновик Wplace">Кисть</button>
        </nav>
        <button id="fold" title="Свернуть панель" aria-label="Свернуть панель">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><path d="M3 8h10"/></svg>
        </button>
      </header>
      <div id="line"><span id="status"></span><button id="clear" hidden title="Удалить локальную пробу">Очистить</button></div>
      <div id="warn" hidden>
        <b>Кисть добавляет программные клики.</b> Wplace отмечает их как автоматические. Возможна постоянная блокировка аккаунта.
        <br>Кисть меняет черновик при зажатом пробеле. Подтверждение Paint остаётся за тобой. Пробные точки исчезнут.
        <div class="actions"><button id="back">Назад</button><button id="accept">Включить кисть</button></div>
      </div>
    </section>
  `;
  document.documentElement.append(host);
  const el = (s) => root.querySelector(s);
  const panel = el('section'),
    ink = el('canvas'),
    ctx = ink.getContext('2d');
  const status = el('#status'),
    warn = el('#warn');
  const preview = new Map();

  let map = null,
    canvas = null,
    mode = 'try',
    previousMode = 'try',
    stairs = true,
    inverse = 0;
  let stroke = null,
    captured = false,
    pointer = null,
    seen = new Set(),
    frame = 0;
  let acknowledged = false,
    note = '',
    noteUntil = 0,
    lastZoom = -1,
    lastUI = '';
  let initialized = false,
    wasPainting = false,
    lookups = 0,
    finding = false;
  const toWorld = ({ lng, lat }) => [
    ((lng + 180) * WORLD) / 360,
    ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) * WORLD) / 2,
  ];
  const modX = (x) => ((x % WORLD) + WORLD) % WORLD;
  const allowed = (x, y) => ((x + y) & 1) === inverse;
  const painting = () => document.querySelector('.game-paint-panel');
  const swatch = (box) =>
    box?.querySelector('.game-color-swatch[aria-pressed=true], [id^="color-"][aria-pressed=true]');
  const pencil = () => canvas?.style.cursor.includes('--cursor-pencil');
  const isReady = () => map && canvas?.isConnected && !map.isMoving();
  const overCanvas = (p) => !!p && canvas && document.elementFromPoint(p.x, p.y) === canvas;
  const scale = () => (512 * Math.pow(2, map.getZoom())) / WORLD;

  // Read only the map's public projection and camera. Never edit site state.
  function valid(candidate, node) {
    return (
      candidate &&
      typeof candidate.getCanvas === 'function' &&
      typeof candidate.unproject === 'function' &&
      typeof candidate.isMoving === 'function' &&
      typeof candidate.getZoom === 'function' &&
      candidate.getCanvas() === node
    );
  }
  async function findMap(node) {
    // When installed, RusMarble already exposes the live MapLibre instance.
    if (valid(document.head?.__bmmap, node)) return document.head.__bmmap;
    for (const b of document.querySelectorAll('.right-3>button, button.btn-square')) {
      const candidate = b.__click?.[3]?.v;
      if (valid(candidate, node)) return candidate;
    }
    // Current Wplace exposes its camera on an already loaded Svelte layout module.
    // Reuse the browser's ES module cache. Only consider the site's own layout assets.
    const links = Array.from(document.querySelectorAll('link[rel="modulepreload"]'), (a) => a.href);
    const start = links.findIndex((h) => h.includes('/nodes/2.'));
    if (start < 0) return null;
    const end = links.findIndex((h, i) => i > start && h.includes('/nodes/'));
    const layout = links.slice(start + 1, end > start ? Math.min(start + 19, end) : start + 15);
    const candidates = new Set([layout[2], ...layout]);
    for (const url of candidates) {
      if (
        !url ||
        !url.startsWith(location.origin + '/_app/immutable/chunks/') ||
        !/^\/_app\/immutable\/chunks\/[\w-]+\.js$/.test(new URL(url).pathname)
      )
        continue;
      try {
        const module = await import(url);
        for (const item of Object.values(module)) {
          if (!item || typeof item !== 'object') continue;
          const getter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(item) || {}, 'map')?.get;
          if (!getter) continue;
          const instance = item.map;
          if (valid(instance, node)) return instance;
        }
      } catch {
        /* The site may have changed layouts. Keep controls inactive. */
      }
    }
    return null;
  }

  function geometry(forGuide = false) {
    if (!map || !canvas?.isConnected || (!forGuide && map.isMoving()) ||
        Math.abs(map.getBearing()) > 0.00001 || Math.abs(map.getPitch()) > 0.00001) return null;
    const r = canvas.getBoundingClientRect();
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      step = scale();
    if (w < 1 || h < 1 || !Number.isFinite(step) || step < MIN_STEP || r.width < 1 || r.height < 1)
      return null;
    const [cx, cy] = toWorld(map.unproject([w / 2, h / 2]));
    const sx = (step * r.width) / w,
      sy = (step * r.height) / h;
    if (![sx, sy, cx, cy].every(Number.isFinite) || Math.min(sx, sy) < MIN_STEP) return null;
    const midX = r.left + r.width / 2,
      midY = r.top + r.height / 2;
    return {
      r,
      w,
      h,
      sx,
      sy,
      cx,
      cy,
      midX,
      midY,
      cell: (p) => [Math.floor(cx + (p.x - midX) / sx), Math.floor(cy + (p.y - midY) / sy)],
      point: (x, y) => ({ x: midX + (x + 0.5 - cx) * sx, y: midY + (y + 0.5 - cy) * sy }),
    };
  }
  function message(text, duration = 2200) {
    note = text;
    noteUntil = performance.now() + duration;
    panel.classList.remove('small');
    refresh();
  }
  function refresh() {
    const box = painting();
    let text = '',
      warned = false;
    if (!map) text = 'Подключаюсь к карте…';
    else if (mode === 'off') text = 'Работает обычная кисть Wplace';
    else if (performance.now() < noteUntil) {
      text = note;
      warned = true;
    } else if (stroke?.paused) text = 'Пауза · ' + stroke.paused;
    else if (scale() < MIN_STEP) text = 'Приблизь карту колёсиком мыши';
    else if (stroke?.skips >= 3) text = 'Пробел зажат · сдвинься на клетку вбок';
    else if (mode === 'try')
      text = preview.size
        ? 'Проба на экране · ' + preview.size + ' кл.'
        : 'Проба на экране · зажми пробел и веди мышью';
    else if (!box) text = 'Открой Paint и выбери цвет';
    else if (!pencil()) text = 'Выбери карандаш в палитре Wplace';
    else if (swatch(box)?.id === 'color-0') text = 'Выбери непрозрачный цвет';
    else text = stroke ? 'Пробел зажат · в штрихе ' + seen.size + ' кл.' : 'Черновик Wplace · пробел + мышь';
    const small = panel.classList.contains('small');
    if (status.textContent !== text) status.textContent = text;
    if (status.dataset.warn !== String(warned)) status.dataset.warn = String(warned);
    const snapshot = [mode, inverse, stairs, small, warn.hidden, !!preview.size].join('|');
    if (snapshot === lastUI) return;
    lastUI = snapshot;
    el('#clear').hidden = mode !== 'try' || !preview.size;
    el('#line').hidden = !warn.hidden;
    panel.dataset.mode = mode;
    el('#stairs').setAttribute('aria-pressed', String(stairs));
    for (const name of ['off', 'try', 'live'])
      el('#' + name).setAttribute('aria-pressed', String(mode === name));
    el('#phase').dataset.inverse = String(inverse);
    el('#phase span').textContent =
      (small ? { try: 'Проба', off: 'Выкл', live: 'Кисть' }[mode] : 'Сетка') + (inverse ? ' Б' : ' А');
    el('#phase').title = small ? 'Развернуть шахматную кисть' : 'Сдвинуть сетку на одну клетку · Alt+X';
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function draw() {
    frame = 0;
    ctx.clearRect(0, 0, ink.width, ink.height);
    if (!map || mode === 'off' || !warn.hidden) return;
    const g = geometry(true);
    if (!g) return;
    const { r, sx, sy } = g,
      dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(r.width * dpr),
      h = Math.round(r.height * dpr);
    if (ink.width !== w || ink.height !== h) {
      ink.width = w;
      ink.height = h;
    }
    ink.style.cssText =
      'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;';
    ctx.setTransform(w / r.width, 0, 0, h / r.height, 0, 0);
    const block = (x, y, color, alpha, pad) => {
      const p = g.point(x, y);
      const left = p.x - r.left - sx / 2,
        top = p.y - r.top - sy / 2;
      if (left > r.width || top > r.height || left + sx < 0 || top + sy < 0) return;
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.fillRect(left + pad, top + pad, sx - 2 * pad, sy - 2 * pad);
    };
    if (mode === 'try') {
      for (const [k, col] of preview) {
        const x = k % WORLD,
          y = Math.floor(k / WORLD);
        block(x + Math.round((g.cx - x) / WORLD) * WORLD, y, col, 0.93, Math.min(0.6, sx * 0.045));
      }
    }
    // The overlay follows the pointer independently of the stroke and never dispatches input.
    const box = painting();
    if (overCanvas(pointer) && !modalOpen() &&
        (box || (mode === 'try' && !panel.classList.contains('small')))) {
      const [x, y] = g.cell(pointer);
      const onGrid = allowed(x, y);
      ctx.save();
      if (box) {
        const bounds = box.getBoundingClientRect();
        ctx.beginPath();
        ctx.rect(0, 0, r.width, r.height);
        ctx.rect(bounds.left - r.left, bounds.top - r.top, bounds.width, bounds.height);
        ctx.clip('evenodd');
      }
      const outline = (u, v, color, alpha, width) => {
        const p = g.point(u, v);
        const pad = Math.min(Math.min(sx, sy) * .22, width / 2 + .75);
        ctx.globalAlpha = alpha;
        ctx.lineWidth = Math.min(width, sx / 3, sy / 3);
        ctx.strokeStyle = color;
        ctx.strokeRect(p.x - r.left - sx / 2 + pad, p.y - r.top - sy / 2 + pad, sx - pad*2, sy - pad*2);
      };
      if (stairs) {
        // Both diagonal arms keep the same parity. An amber outline means this diagonal is skipped.
        const tint = onGrid ? '#42ffe0' : '#ffc16e';
        for (let i = 1; i <= 10; i++) {
          const fade = 1 - (i - 1) * .075;
          for (const dx of [-i, i]) for (const dy of [-i, i]) {
            const u = x + dx, v = y + dy;
            if (v < 0 || v >= WORLD) continue;
            block(u, v, tint, (onGrid ? .24 : .095) * fade, Math.min(1, sx * .07));
            if (Math.min(sx, sy) >= 6) {
              outline(u, v, '#0f233e', .62 * fade, 2.4);
              outline(u, v, tint, .9 * fade, 1.3);
            }
          }
        }
      } else {
        for (let j = -2; j <= 2; j++)
          for (let i = -2; i <= 2; i++) {
            if (allowed(x + i, y + j)) block(x + i, y + j, '#08dcb2', 0.24, Math.min(1, sx * 0.08));
          }
      }
      outline(x, y, '#102139', .92, 3.2);
      outline(x, y, onGrid ? '#49ffe1' : '#ffae4f', 1, 2);
      ctx.restore();
    }
    ctx.resetTransform();
    ctx.globalAlpha = 1;
  }
  function finish() {
    const active = !!stroke;
    stroke = null;
    seen.clear();
    if (active) refresh();
    schedule();
  }
  // A temporary obstruction breaks only the line, not the physical key hold.
  // Never resume from a timer, key repeat, or a camera event.
  function pause(reason) {
    if (!stroke || stroke.paused === reason) return;
    stroke.paused = reason;
    stroke.prev = null;
    stroke.g = null;
    stroke.skips = 0;
    refresh();
    schedule();
  }
  function setMode(name) {
    finish();
    noteUntil = 0;
    warn.hidden = true;
    if (name === 'live' && !acknowledged) {
      warn.hidden = false;
      panel.classList.remove('small');
    } else {
      if (name !== 'off') previousMode = name;
      if (name !== mode) preview.clear();
      mode = name;
    }
    refresh();
  }
  function flip() {
    finish();
    inverse ^= 1;
    noteUntil = 0;
    preview.clear();
    refresh();
  }
  function toggleGuide() {
    stairs = !stairs;
    refresh();
    schedule();
  }
  function action(id, fn) {
    el('#' + id).addEventListener('click', (e) => {
      if (!e.isTrusted) return;
      e.currentTarget.blur();
      fn();
    });
  }
  for (const name of ['off', 'try', 'live']) action(name, () => setMode(name));
  action('back', () => setMode(mode));
  action('stairs', toggleGuide);
  action('accept', () => {
    acknowledged = true;
    setMode('live');
  });
  action('phase', () => {
    if (panel.classList.contains('small')) {
      panel.classList.remove('small');
      refresh();
    } else flip();
  });
  action('fold', () => {
    warn.hidden = true;
    panel.classList.add('small');
    refresh();
  });
  action('clear', () => {
    finish();
    preview.clear();
    noteUntil = 0;
    refresh();
  });

  // Sample a one-cell-wide line in world coordinates. Reversing a stroke gives the same set.
  function visitSegment(from, to, visit) {
    const [x0, y0] = from,
      [x1, y1] = to;
    const dx = x1 - x0,
      dy = y1 - y0,
      length = Math.max(Math.abs(dx), Math.abs(dy));
    if (length > 512) {
      finish();
      message('Большой скачок курсора. Зажми пробел заново.');
      return;
    }
    if (!length) {
      visit(x1, y1);
      return;
    }
    for (let i = 0; i <= length && stroke && !stroke.paused; i++) {
      const x = x0 + Math.round((dx * i) / length),
        y = y0 + Math.round((dy * i) / length);
      visit(x, y);
    }
  }
  function stopWith(text) {
    finish();
    message(text);
  }
  function outputCell(g, x, y) {
    if (!stroke || !allowed(x, y) || y < 0 || y >= WORLD) return;
    const id = y * WORLD + modX(x);
    if (seen.has(id)) return;
    const center = g.point(x, y);
    if (!overCanvas(center)) return;
    if (mode === 'try') {
      if (preview.size >= MAX_PREVIEW && !preview.has(id))
        return stopWith('Пробный слой заполнен. Нажми «Очистить».');
      seen.add(id);
      preview.set(id, stroke.color);
      return;
    }
    if (mode !== 'live' || !acknowledged || !captured) return;
    if (!isReady()) return pause('карта движется');
    if (!stroke.box?.isConnected || !pencil()) return pause('проверь карандаш');
    // DOM mouse coordinates are integer CSS pixels. Verify the destination after rounding.
    const clientX = Math.round(center.x),
      clientY = Math.round(center.y);
    const [actualX, actualY] = toWorld(
      map.unproject([((clientX - g.r.left) * g.w) / g.r.width, ((clientY - g.r.top) * g.h) / g.r.height])
    );
    if (modX(Math.floor(actualX)) !== modX(x) || Math.floor(actualY) !== y) {
      return pause('проверяю привязку сетки');
    }
    if (document.elementFromPoint(clientX, clientY) !== canvas) return;
    seen.add(id);
    // One ordinary synthetic mouse click on the canvas. No submit, API calls or background queue.
    const base = {
      view: window,
      bubbles: true,
      cancelable: true,
      clientX,
      clientY,
      button: 0,
      detail: 1,
      composed: true,
    };
    for (const type of ['mousedown', 'mouseup', 'click']) {
      canvas.dispatchEvent(new MouseEvent(type, { ...base, buttons: type === 'mousedown' ? 1 : 0 }));
    }
  }
  function stepStroke() {
    if (!stroke) return;
    if (!captured || document.hidden || !warn.hidden) return finish();
    if (modalOpen()) return pause('открыто окно');
    if (pointer?.buttons) return pause('отпусти кнопку мыши');
    if (!isReady()) return pause('карта движется');
    if (!overCanvas(pointer)) return pause('верни курсор на карту');
    if (mode === 'live') {
      const box = painting();
      if (!box || !box.getClientRects().length) return pause('жду палитру');
      if (!pencil()) {
        if (/--cursor-(eraser|color-picker)/.test(canvas.style.cursor))
          return stopWith('Инструмент изменён. Зажми пробел заново.');
        return pause('жду карандаш');
      }
      const selected = swatch(box)?.id;
      if (!selected && stroke.selected) return pause('жду выбранный цвет');
      if (selected !== stroke.selected || selected === 'color-0')
        return stopWith('Цвет изменён. Зажми пробел заново.');
      if (stroke.box !== box) {
        stroke.box = box;
        stroke.prev = null;
        stroke.g = null;
      }
    }
    if (!stroke.g) stroke.g = geometry();
    if (!stroke.g) return pause('приблизь карту');
    if (stroke.paused) {
      stroke.paused = '';
      refresh();
    }
    const g = stroke.g;
    const here = g.cell(pointer);
    const prev = stroke.prev;
    if (prev && prev[0] === here[0] && prev[1] === here[1]) return;
    let hitGrid = false;
    stroke.prev = here;
    visitSegment(prev || here, here, (x, y) => {
      if (allowed(x, y)) hitGrid = true;
      outputCell(g, x, y);
    });
    if (stroke && !stroke.paused) stroke.skips = hitGrid ? 0 : stroke.skips + 1;
    refresh();
    schedule();
  }
  function begin() {
    if (!warn.hidden || mode === 'off') return;
    const box = painting(),
      selected = swatch(box);
    if (mode === 'live') {
      if (!box || !box.getClientRects().length) return message('Сначала открой Paint и выбери цвет');
      if (selected?.id === 'color-0') return message('Выбери непрозрачный цвет');
      if (/--cursor-(eraser|color-picker)/.test(canvas.style.cursor))
        return message('Нужен обычный карандаш Wplace');
    }
    const color =
      selected && selected.id !== 'color-0' ? getComputedStyle(selected).backgroundColor : '#00ae92';
    seen.clear();
    noteUntil = 0;
    // Keep a pending stroke even if Space was pressed during scroll easing,
    // a drag or a temporary overlay. Only a fresh pointer move can resume it.
    stroke = { g: null, box, selected: selected?.id, color, prev: null, paused: '', skips: 0 };
    stepStroke();
    schedule();
  }
  function editable(e) {
    return e
      .composedPath()
      .some(
        (n) =>
          n instanceof Element &&
          (n.matches('input,textarea,select,[role="textbox"],[role="combobox"]') || n.isContentEditable)
      );
  }
  function consume(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  function modalOpen() {
    return (
      document.querySelector('dialog:modal') ||
      [...document.querySelectorAll('[aria-modal="true"]:not([hidden])')].some(
        (item) => item.getClientRects().length
      )
    );
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (!e.isTrusted || e.isComposing || e.defaultPrevented || panel.hidden) return;
      const space = e.code === 'Space' || e.key === ' ';
      if (space && captured && (e.repeat || stroke)) {
        consume(e);
        return;
      }
      if (editable(e)) return;
      if (modalOpen()) {
        if (e.key === 'Escape' && stroke) finish();
        return;
      }
      if (e.key === 'Escape' && (!warn.hidden || stroke)) {
        if (!warn.hidden) setMode(mode);
        finish();
        consume(e);
        return;
      }
      if (e.altKey && !e.shiftKey && !e.ctrlKey && !e.metaKey && ['KeyX','KeyQ','KeyL'].includes(e.code)) {
        consume(e);
        if (e.repeat) return;
        if (e.code === 'KeyX') flip();
        else if (e.code === 'KeyL') toggleGuide();
        else setMode(mode === 'off' ? previousMode : 'off');
        return;
      }
      if (!space || mode === 'off' || e.ctrlKey || e.metaKey || e.altKey) return;
      if (!overCanvas(pointer) && !painting() && !stroke) return;
      if (e.target === host && !overCanvas(pointer)) return;
      consume(e);
      if (e.repeat || !map) return;
      captured = true;
      begin();
    },
    true
  );
  window.addEventListener(
    'keyup',
    (e) => {
      if (e.isTrusted && captured && (e.code === 'Space' || e.key === ' ')) {
        captured = false;
        finish();
      }
    },
    true
  );
  window.addEventListener(
    'mousemove',
    (e) => {
      if (!e.isTrusted || panel.hidden) return;
      pointer = { x: e.clientX, y: e.clientY, buttons: e.buttons };
      if (stroke) stepStroke();
      if (mode !== 'off' && (stroke || preview.size || !panel.classList.contains('small') || painting()))
        schedule();
    },
    { capture: true, passive: true }
  );
  function reset() {
    captured = false;
    pointer = null;
    finish();
  }
  for (const name of ['blur', 'pagehide', 'pointercancel']) window.addEventListener(name, reset);
  window.addEventListener('resize', moved);
  window.addEventListener(
    'focusin',
    (e) => {
      if (stroke && editable(e)) finish();
    },
    true
  );
  document.addEventListener('visibilitychange', reset);
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isTrusted || panel.hidden) return;
      pointer = { x: e.clientX, y: e.clientY, buttons: e.buttons };
      if (stroke) {
        if (e.target === canvas && e.pointerType === 'mouse') {
          pause('отпусти кнопку мыши');
        } else finish();
      }
      schedule();
    },
    true
  );
  window.addEventListener(
    'pointerup',
    (e) => {
      if (!e.isTrusted || panel.hidden) return;
      pointer = { x: e.clientX, y: e.clientY, buttons: e.buttons };
      if (stroke && !e.buttons) pause('продолжи движение по карте');
      schedule();
    },
    true
  );
  window.addEventListener(
    'wheel',
    () => {
      if (stroke) pause('меняется масштаб');
    },
    { capture: true, passive: true }
  );
  window.addEventListener(
    'mouseout',
    (e) => {
      if (!e.relatedTarget) {
        pointer = null;
        pause('верни курсор на карту');
        schedule();
      } else if (e.target === canvas && e.relatedTarget !== canvas) pause('верни курсор на карту');
    },
    true
  );

  function moved() {
    if (stroke) pause('карта движется');
    schedule();
  }
  function settled() {
    if (stroke?.paused) pause('продолжи движение по карте');
    if (map) lastZoom = map.getZoom();
    schedule();
    refresh();
  }
  function disconnect() {
    if (map) {
      map.off('movestart', moved);
      map.off('move', moved);
      map.off('moveend', settled);
      map.off('resize', moved);
    }
    map = null;
    canvas = null;
    lookups = 0;
    initialized = false;
    reset();
    preview.clear();
    panel.hidden = true;
    acknowledged = false;
    mode = previousMode = 'try';
    warn.hidden = true;
  }
  async function connect() {
    if (finding) return;
    if (map && !canvas?.isConnected) disconnect();
    const node = document.querySelector(
      '#map .maplibregl-canvas-container > canvas.maplibregl-canvas[tabindex], #map canvas.maplibregl-canvas[tabindex]'
    );
    if (!node) {
      if (!map) panel.hidden = true;
      return;
    }
    if (!map) {
      finding = true;
      try {
        const candidate = await findMap(node);
        if (!candidate || !node.isConnected) {
          if (++lookups >= 6) {
            panel.hidden = false;
            status.textContent = 'Карта недоступна. Обнови страницу или включи RusMarble.';
          }
          return;
        }
        map = candidate;
        canvas = node;
        map.on('movestart', moved);
        map.on('move', moved);
        map.on('moveend', settled);
        map.on('resize', moved);
        panel.hidden = false;
        schedule();
      } finally {
        finding = false;
      }
    }
    const open = !!painting();
    if (!initialized || (open && !wasPainting)) {
      panel.classList.toggle('small', !open);
      initialized = true;
    }
    wasPainting = open;
    if (lastZoom !== map.getZoom()) {
      lastZoom = map.getZoom();
      schedule();
    }
    refresh();
  }
  connect();
  setInterval(connect, 800);
})();
