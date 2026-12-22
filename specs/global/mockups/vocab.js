// Shared helpers for spec 117 mockups. Data is illustrative, not real song output.
const BB = (() => {
  const toks = (s) => s.trim().split(/\s+/);
  const kind = (t) => (t === '.' ? 'rest' : t === '_' ? 'sus' : 'on');

  // Pitch contour (user decision 2026-12: "pitch contour everywhere", recorded
  // in specs 126/127). Same semantics as the app's Song-page roll
  // (packages/app-core/src/editor/song-page-model.ts): note tokens map to MIDI
  // pitch normalized 0-1 within the strip's own range; unpitched hits (drum
  // instrument tokens) sit at a fixed mid height (0.5); rests and sustains
  // are gaps (-1); a strip with no pitched notes renders flat 0.45 bars.
  const NOTE_RE = /^([A-Ga-g])([#b]?)(-?\d+)$/;
  const PITCH = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
  function noteMidi(t) {
    const m = NOTE_RE.exec(t);
    if (!m) return null;
    let semi = PITCH[m[1].toLowerCase()] ?? 0;
    if (m[2] === '#') semi += 1;
    if (m[2] === 'b') semi -= 1;
    return semi + (Number(m[3]) + 1) * 12;
  }
  function contour(tokens) {
    const raw = tokens.map((t) => {
      if (t === '.' || t === '_' || t === '-') return -1;
      const midi = noteMidi(t);
      return midi == null ? 0.5 : midi;
    });
    const notes = raw.filter((n) => n > 1);
    if (notes.length === 0) return raw.map((n) => (n < 0 ? -1 : 0.45));
    const min = Math.min(...notes);
    const max = Math.max(...notes);
    const span = Math.max(1, max - min);
    return raw.map((n) => (n < 0 ? -1 : n <= 1 ? n : (n - min) / span));
  }
  const bar = (s) => `height:${s < 0 ? 0 : Math.max(15, Math.round(s * 100))}%`;

  const PAT = {
    lead_a: toks('C5 _ . E5 . . G5 _ _ . C6 . G5 . E5 .'),
    lead_b: toks('D5 _ . F5 . . A5 _ _ . D6 . A5 . F5 .'),
    harm_a: toks('E4 _ _ _ . . G4 _ _ _ . . E4 _ . .'),
    bass_a: toks('C3 . C3 . G2 . G2 . A2 . A2 . F2 . G2 . C3 . C3 . G2 . G2 . A2 _ _ _ G2 _ _ .'),
    drum_4: toks('C6 . G6 .'),
    drum_fill: toks('C6 . G6 C6 D6 . G6 . C6 C6 D6 . D6 D6 D6 D6'),
    rest16: toks('. . . . . . . . . . . . . . . .'),
    tie16: toks('_ _ _ _ _ _ _ _ . . . . . . . .'),
  };

  function cell(t, opts = {}) {
    const k = kind(t);
    const cls = ['cell', k];
    if (opts.repeat) cls.push('repeat');
    if (opts.cut) cls.push('cut');
    if (opts.selected) cls.push('selected');
    if (opts.silence) cls.push('silence');
    const label = k === 'on' ? t : '';
    const fx = opts.fx ? `<span class="fx">${opts.fx}</span>` : '';
    const gh = opts.ghosts && opts.ghosts.length
      ? `<span class="gh">${opts.ghosts.map((c) => `<i style="background:var(--${c})"></i>`).join('')}</span>`
      : '';
    return `<div class="${cls.join(' ')}">${label}${fx}${gh}</div>`;
  }

  // Row of step cells across a window; shorter patterns repeat as repeat passes.
  function cells(tokens, o = {}) {
    const win = o.window || tokens.length;
    const out = [];
    for (let i = 0; i < win; i++) {
      const inPat = i < tokens.length;
      const t = tokens[i % tokens.length];
      const ghosts = (o.ghosts || [])
        .filter((g) => kind(g.tokens[i % g.tokens.length]) === 'on')
        .map((g) => g.ch);
      out.push(cell(t, {
        repeat: !inPat,
        selected: o.selected === i,
        fx: (o.fx || {})[i],
        silence: o.silence,
        ghosts,
      }));
    }
    return out.join('');
  }

  function restartMarkers(len, win, cellPx, gap = 4) {
    let s = '';
    for (let i = len; i < win; i += len) {
      const col = i % 16;
      if (col === 0) continue;
      s += `<span class="marker-restart" style="left:${col * (cellPx + gap) - gap / 2 - 1}px"></span>`;
    }
    return s;
  }

  function mini(tokens, n = 16) {
    return `<div class="mini">${contour(tokens.slice(0, n)).map((s) => `<i style="${bar(s)}"></i>`).join('')}</div>`;
  }

  function valueField(label, { value, min, max, step = 1, unit = '' }) {
    const unitName = unit === '%' ? 'percent' : unit;
    return `<span class="value-field">
      <input class="control-input" type="number" aria-label="${label}${unitName ? ` (${unitName})` : ''}" value="${value}" min="${min}" max="${max}" step="${step}">
      ${unit ? `<span aria-hidden="true">${unit}</span>` : ''}
    </span>`;
  }

  function rangeValue(label, options) {
    const { value, min, max, step = 1, unit = '', vertical = false } = options;
    return `<div class="range-value${vertical ? ' range-value-vertical' : ''}">
      <input type="range" aria-label="${label}"${vertical ? ' aria-orientation="vertical"' : ''}${unit ? ` data-unit="${unit}" aria-valuetext="${value}${unit === '%' ? '' : ' '}${unit}"` : ''} value="${value}" min="${min}" max="${max}" step="${step}">
      ${valueField(`${label} value`, options)}
    </div>`;
  }

  function select(label, value, choices) {
    return `<select class="control-input" aria-label="${label}">${choices.map((choice) => {
      const [key, text] = Array.isArray(choice) ? choice : [choice, choice];
      return `<option value="${key}"${key === value ? ' selected' : ''}>${text}</option>`;
    }).join('')}</select>`;
  }

  function parameter(label, options) {
    const control = options.choices ? select(label, options.value, options.choices)
      : options.slider ? rangeValue(label, options)
      : valueField(label, options);
    return `<div class="parameter">
      <span class="parameter-label">${label}</span>
      ${control}
    </div>`;
  }

  function noteParameters({ pitch, length, noise = false }) {
    const pitchNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const pitches = Array.from({ length: 73 }, (_, i) => `${pitchNames[i % 12]}${1 + Math.floor(i / 12)}`);
    const pan = [['L', 'Left'], ['C', 'Centre'], ['R', 'Right']];
    return (noise ? '' : parameter('Pitch', { value: pitch, choices: pitches }))
      + parameter('Length', { value: length, min: 1, max: 64 })
      + parameter('Pan', { value: noise ? 'L' : 'C', choices: pan });
  }

  function vibratoParameters(depth, rate) {
    return parameter('Depth', { value: depth, min: 0, max: 15, slider: true })
      + parameter('Rate', { value: rate, min: 0, max: 100 });
  }

  function syncRanges() {
    document.addEventListener('keydown', (event) => {
      const slider = event.target;
      if (!slider.matches('.range-value input[type=range]')) return;
      if (event.key !== 'PageUp' && event.key !== 'PageDown') return;
      event.preventDefault();
      slider.value = slider.valueAsNumber + (event.key === 'PageUp' ? 10 : -10) * Number(slider.step);
      slider.dispatchEvent(new Event('input', { bubbles: true }));
    });
    document.addEventListener('input', (event) => {
      const range = event.target.closest('.range-value');
      if (!range || event.target.type !== 'range') return;
      range.querySelector('input[type=number]').value = event.target.value;
      updateRangeValueText(event.target);
    });
    document.addEventListener('change', (event) => {
      const range = event.target.closest('.range-value');
      if (!range || event.target.type !== 'number') return;
      const slider = range.querySelector('input[type=range]');
      if (Number.isFinite(event.target.valueAsNumber)) slider.value = event.target.value;
      event.target.value = slider.value;
      updateRangeValueText(slider);
    });
  }

  function updateRangeValueText(slider) {
    const unit = slider.dataset.unit;
    if (unit) slider.setAttribute('aria-valuetext', `${slider.value}${unit === '%' ? '' : ' '}${unit}`);
  }

  function block(b, stepPx) {
    const notes = b.tokens && !b.silence
      ? `<div class="notes">${contour(b.tokens.slice(0, 16)).map((s) => `<i style="${bar(s)}"></i>`).join('')}</div>`
      : '';
    const cls = ['block', b.cls || ''];
    if (b.silence) cls.push('silence');
    return `<div class="${cls.join(' ')}" style="left:${b.start * stepPx}px;width:${b.len * stepPx - 4}px">
      <div class="bn">${b.name}</div><div class="bl">${b.len} st${b.silence ? ' · silence' : ''}</div>${notes}</div>`;
  }

  const PAGES = ['Song', 'Sequence', 'Pattern', 'Instrument', 'Mix'];

  const GB_CHANNELS = ['Pulse 1', 'Pulse 2', 'Wave', 'Noise'].map((name, index) => ({ id: index + 1, name }));

  function channelButtons({ id, name, muted = false, solo = false }, compact = false) {
    return `<span class="channel-actions">
      <button type="button" class="control-button${compact ? ' compact' : ''}" aria-label="Mute ${name}"${compact ? ` title="Mute ${name}"` : ''} aria-pressed="${muted}" data-mute="${id}">${compact ? 'M' : 'Mute'}</button>
      <button type="button" class="control-button${compact ? ' compact' : ''}" aria-label="Solo ${name}"${compact ? ` title="Solo ${name}"` : ''} aria-pressed="${solo}" data-solo="${id}">${compact ? 'S' : 'Solo'}</button>
    </span>`;
  }

  function channelsTool(channels = GB_CHANNELS) {
    return `<details class="channels-tool">
      <summary class="control-button">Channels<span data-channel-summary></span></summary>
      <div class="channels-popover" role="group" aria-label="Channel monitoring">
        <div class="channels-popover-title">Channel monitoring</div>
        ${channels.map((channel) => `<div class="channel-tool-row ch${channel.id}">
          <span class="chnum">${channel.id}</span><span>${channel.name}</span>
          ${channelButtons(channel)}
        </div>`).join('')}
        <div class="channel-tool-row"><button type="button" class="control-button" data-channel-clear="mute">Unmute all</button>
          <button type="button" class="control-button" data-channel-clear="solo">Clear solo</button></div>
      </div>
    </details>`;
  }

  function bindChannels() {
    const states = { mute: new Set(), solo: new Set() };
    for (const action of Object.keys(states)) {
      for (const button of document.querySelectorAll(`[data-${action}][aria-pressed="true"]`)) {
        states[action].add(button.dataset[action]);
      }
    }
    function update() {
      for (const [action, channels] of Object.entries(states)) {
        for (const button of document.querySelectorAll(`[data-${action}]`)) {
          button.setAttribute('aria-pressed', channels.has(button.dataset[action]));
        }
        for (const button of document.querySelectorAll(`[data-channel-clear="${action}"]`)) {
          button.disabled = channels.size === 0;
        }
      }
      for (const element of document.querySelectorAll('[data-channel-state]')) {
        const id = element.dataset.channelState;
        element.textContent = states.mute.has(id) ? 'Muted' : states.solo.has(id) ? 'Soloed'
          : states.solo.size ? 'Silenced by solo' : 'Audible';
      }
      const labels = [];
      if (states.mute.size) labels.push(`${states.mute.size} muted`);
      if (states.solo.size) labels.push('Solo on');
      for (const element of document.querySelectorAll('[data-channel-summary]')) {
        element.textContent = labels.length ? ` · ${labels.join(' · ')}` : '';
      }
      document.dispatchEvent(new CustomEvent('mock-monitoring-change', { detail: states }));
    }
    document.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-mute], button[data-solo], button[data-channel-clear]');
      if (!button) return;
      const { mute, solo, channelClear } = button.dataset;
      if (channelClear) states[channelClear].clear();
      if (mute && !states.mute.delete(mute)) {
        states.mute.add(mute);
        states.solo.delete(mute);
      }
      if (solo) {
        const wasSoloed = states.solo.has(solo);
        states.solo.clear();
        if (!wasSoloed) {
          states.solo.add(solo);
          states.mute.delete(solo);
        }
      }
      update();
    });
    document.addEventListener('keydown', (event) => {
      const tool = event.target.closest('.channels-tool[open]');
      if (event.key === 'Escape' && tool) {
        event.preventDefault();
        tool.open = false;
        tool.querySelector('summary').focus();
      }
    });
    update();
  }

  function topbar(active, { chip = 'Game Boy', channels = GB_CHANNELS, code = false, fullTransport = false } = {}) {
    const pages = PAGES.map((p, i) => `<span class="${p === active ? 'on' : ''}"><span class="num">${i + 1}</span>${p}</span>`).join('');
    const fitLevel = window.innerWidth <= 900 ? 3 : window.innerWidth <= 1150 ? 2 : window.innerWidth <= 1440 ? 1 : 0;
    const transportRewind = fullTransport ? '<button type="button" class="btn hw transport-rewind" aria-label="Rewind to start" title="Rewind to start">⏮</button>' : '';
    const transportApply = fullTransport ? '<button type="button" class="btn hw transport-apply" aria-label="Apply and replay" title="Apply and replay">↻ Apply</button>' : '';
    const transportPosition = fullTransport ? '<span class="transport-position" aria-label="Position, bar 1 beat 1">001:1</span>' : '';
    return `<header class="topbar">
      <div class="row toolbar-row">
        <span class="logo">BEATBAX</span><span class="file">crypt_of_fallen_kings.bax</span>
        <span class="spacer"></span>
        ${channelsTool(channels)}
        <span class="btn small">Visualizer</span><span class="btn small">Help</span><span class="btn small">Copilot</span>
      </div>
      <div class="row transport-row">
        <span class="seg"><span class="${code ? '' : 'on'}">Visual</span><span class="${code ? 'on' : ''}">Code</span></span>
        <span class="seg pages"${code ? ' aria-disabled="true"' : ''}>${pages}</span>
        <span class="spacer"></span>
        <div class="transport-controls"${fullTransport ? ` data-transport-fit data-fit-level="${fitLevel}"` : ''}>
          ${transportRewind}
          <button type="button" class="btn hw transport-play" aria-label="Play" title="Play" data-transport-state="stopped">▶</button>
          <button type="button" class="btn hw transport-record" aria-label="Arm MIDI step entry" title="MIDI step entry (Code mode only)" disabled>●</button>
          <button type="button" class="btn hw" aria-label="Stop playback" title="Stop">■</button>
          ${transportApply}
          <button type="button" class="btn hw transport-loop" aria-label="Toggle loop" aria-pressed="false" title="Toggle loop">↺</button>
          ${transportPosition}
          <button type="button" class="btn small transport-bpm" aria-label="Tempo: 140 BPM. Open tempo editor" title="Open tempo editor">140 BPM</button>
          <button type="button" class="btn small transport-live" aria-label="Toggle live mode" aria-pressed="false" title="Toggle live mode">⚡ Live off</button>
        </div>
      </div>
    </header>`;
  }

  function laneHead(ch, n, name) {
    return `<div class="lane-head"><span class="chnum">${n}</span><span class="nm">${name}</span><span class="ms"><b>M</b><b>S</b></span></div>`;
  }

  const co = (n, style) => `<span class="callout" style="${style}">${n}</span>`;

  function caption(title, items) {
    return `<div class="caption"><span><b>${title}</b></span><span class="legend">${items.map((t, i) => `<span data-n="${i + 1}">${t}</span>`).join('')}</span></div>`;
  }

  return {
    PAT, PAGES, toks, kind, cell, cells, restartMarkers, mini, valueField, rangeValue, select, parameter,
    noteParameters, vibratoParameters,
    syncRanges, block, topbar, laneHead, channelButtons, channelsTool, bindChannels, co, caption,
  };
})();
