// Shared helpers for spec 117 mockups. Data is illustrative, not real song output.
const BB = (() => {
  const toks = (s) => s.trim().split(/\s+/);
  const kind = (t) => (t === '.' ? 'rest' : t === '_' ? 'sus' : 'on');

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
    return `<div class="mini">${tokens.slice(0, n).map((t) => `<i class="${kind(t)}"></i>`).join('')}</div>`;
  }

  function knob(label, value, frac, target = '', extra = '') {
    return `<div class="knob ${extra}" style="--v:${frac}">
      <div class="dial"></div><div class="kl">${label}</div><div class="kv">${value}</div><div class="kt">${target}</div></div>`;
  }

  function block(b, stepPx) {
    const notes = b.tokens && !b.silence
      ? `<div class="notes">${b.tokens.slice(0, 16).map((t) => `<i style="height:${kind(t) === 'on' ? 100 : kind(t) === 'sus' ? 45 : 0}%"></i>`).join('')}</div>`
      : '';
    const cls = ['block', b.cls || ''];
    if (b.silence) cls.push('silence');
    return `<div class="${cls.join(' ')}" style="left:${b.start * stepPx}px;width:${b.len * stepPx - 4}px">
      <div class="bn">${b.name}</div><div class="bl">${b.len} st${b.silence ? ' · silence' : ''}</div>${notes}</div>`;
  }

  const PAGES = ['Song', 'Sequence', 'Pattern', 'Instrument', 'Mix'];

  function topbar(active) {
    const pages = PAGES.map((p, i) => `<span class="${p === active ? 'on' : ''}"><span class="num">${i + 1}</span>${p}</span>`).join('');
    return `<header class="topbar">
      <div class="row toolbar-row">
        <span class="logo">BEATBAX</span><span class="file">crypt_of_fallen_kings.bax</span>
        <span class="spacer"></span>
        <span class="btn small">Visualizer</span><span class="btn small">Help</span><span class="btn small">Copilot</span>
      </div>
      <div class="row transport-row">
        <span class="seg"><span class="on">Visual</span><span>Code</span></span>
        <span class="seg pages">${pages}</span>
        <span class="spacer"></span>
        <span class="btn hw">&#9632;</span><span class="btn hw lit">&#9654;</span><span class="btn hw">&#10227;</span>
        <span style="color:var(--muted)">140 BPM · Game Boy</span>
        <span class="btn small">&#9889; Live off</span>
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

  return { PAT, PAGES, toks, kind, cell, cells, restartMarkers, mini, knob, block, topbar, laneHead, co, caption };
})();
