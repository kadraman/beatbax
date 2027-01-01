// Source for generated `01-sequence-page.html` — edit here, then run `node generate.mjs`.
export default {
  slug: "01-sequence-page",
  title: 'Desktop Mockup 01 - Sequence Page',
  widths: ['1024', '1280', '1920'],
  variants: [{ suffix: 'drawer-closed', query: { drawer: 'closed' }, widths: ['1024'] }],
  style: `  .narrow .step-editor { grid-template-columns: 1fr; }
   .sequence-parameters { position: relative; width: 416px; margin: 8px; }
   .narrow .sequence-parameters { width: auto; margin-top: 0; }
   .grid-wrap .lane { grid-template-columns: 152px 1fr; }
   .grid-wrap .ruler { margin-left: 152px; }
   .lane-head .channel-actions { margin-inline-start: auto; }
  .narrow .topbar .row { gap: 8px; }
  .narrow .hide-narrow { display: none; }
  .narrow { --cell: 32px; }
  .wide { --cell: 46px; }
  .wide .cell { font-size: 12px; }
  .sequence-context { display: flex; align-items: center; gap: 8px; margin: 0 0 8px; padding: 6px 10px; border: 1px solid var(--edge); border-radius: 6px; background: var(--panel); font-size: 11px; }
  .sequence-context .trail { color: var(--muted); }
  .scrim { position: absolute; inset: 46px 0 0 0; background: rgba(0,0,0,.35); z-index: 25; }
  .scrim[hidden], .drawer[hidden] { display: none; }
  .drawer-hint { color: var(--muted); font-size: 10px; line-height: 1.4; }
  .bank-item .meta.unused { color: var(--bb-color-status-warning); }
  .count-tag { display: inline-block; padding: 0 5px; border-radius: 3px; font-size: 10px; letter-spacing: normal; background: var(--panel-3); color: var(--muted); }
`,
  script: `
const query = new URLSearchParams(location.search);
const narrow = query.get('w') === '1024';
const drawerOverlay = narrow && query.get('drawer') !== 'closed';
const W = Number(query.get('w')) || 1920;
const H = ({ 1024: 700, 1280: 900, 1920: 1080 })[W] || 1080;
const P = BB.PAT;
const stepPx = W >= 1920 ? 11 : 9;
const co = (n, style) => \`<span class="callout" style="\${style}">\${n}</span>\`;

const lanes = [
  { ch: 'ch1', n: 1, name: 'Pulse 1', blocks: [
    { name: 'lead_a', len: 16, start: 0, tokens: P.lead_a },
    { name: 'lead_a', len: 16, start: 16, tokens: P.lead_a, cls: 'linked' },
    { name: 'lead_b', len: 16, start: 32, tokens: P.lead_b },
    { name: 'lead_a', len: 16, start: 48, tokens: P.lead_a, cls: 'linked selected' },
    { name: 'lead_b', len: 16, start: 64, tokens: P.lead_b, cls: 'linked' },
    { name: 'lead_a', len: 16, start: 80, tokens: P.lead_a, cls: 'linked' },
  ]},
  { ch: 'ch2', n: 2, name: 'Pulse 2', blocks: [
    { name: 'rest16', len: 16, start: 0, silence: true },
    { name: 'harm_a', len: 16, start: 16, tokens: P.harm_a },
    { name: 'harm_a', len: 16, start: 32, tokens: P.harm_a, cls: 'linked' },
    { name: 'harm_a', len: 16, start: 48, tokens: P.harm_a, cls: 'linked' },
    { name: 'harm_a', len: 16, start: 64, tokens: P.harm_a, cls: 'linked' },
  ]},
  { ch: 'ch3', n: 3, name: 'Wave', blocks: [
    { name: 'bass_a', len: 32, start: 0, tokens: P.bass_a },
    { name: 'bass_a', len: 32, start: 32, tokens: P.bass_a, cls: 'linked' },
    { name: 'bass_a', len: 32, start: 64, tokens: P.bass_a, cls: 'linked' },
  ]},
  { ch: 'ch4', n: 4, name: 'Noise', blocks: [
    { name: 'rest16', len: 16, start: 0, silence: true },
    { name: 'drum_4', len: 4, start: 16, tokens: P.drum_4 },
    { name: 'drum_4', len: 4, start: 20, tokens: P.drum_4, cls: 'linked' },
    { name: 'drum_4', len: 4, start: 24, tokens: P.drum_4, cls: 'linked' },
    { name: 'drum_fill', len: 16, start: 28, tokens: P.drum_fill },
    { name: 'drum_4', len: 4, start: 44, tokens: P.drum_4, cls: 'linked' },
    { name: 'drum_fill', len: 16, start: 48, tokens: P.drum_fill, cls: 'linked' },
    { name: 'drum_fill', len: 16, start: 64, tokens: P.drum_fill, cls: 'linked' },
  ]},
];

const ruler = Array.from({ length: 8 }, (_, i) => \`<span style="left:\${i * 16 * stepPx + 3}px">\${i + 1}</span>\`).join('')
  + \`<span class="playhead" style="left:\${54 * stepPx}px"></span>\`;

const laneHTML = lanes.map((l) => \`
  <div class="lane \${l.ch}">
    <div class="lane-head"><span class="chnum">\${l.n}</span><span class="nm">\${l.name}</span>\${BB.channelButtons({ id: l.n, name: l.name }, true)}</div>
    <div class="lane-body" style="--bar:\${16 * stepPx}px">\${l.blocks.map((b) => BB.block(b, stepPx)).join('')}</div>
  </div>\`).join('');

const bankItem = (name, ch, len, uses, tokens, extra = '') => \`
  <div class="bank-item \${ch} \${extra}">
    <div class="row"><span class="name">\${name}</span>
    \${extra.includes('silence') ? '<span class="tag sil">silence</span>' : ''}<span class="meta\${uses === 0 ? ' unused' : ''}">\${uses === 0 ? 'Unused' : len + ' st · ×' + uses}</span></div>
    \${BB.mini(tokens)}
  </div>\`;

const drawer = \`
  <aside class="drawer \${narrow ? 'overlay' : ''}" id="bank-drawer" aria-label="Pattern bank" aria-hidden="\${narrow && !drawerOverlay}"\${narrow && !drawerOverlay ? ' hidden' : ''}>
    <div class="drawer-head">
      <div class="bank-title"><span>Pattern Bank</span><span class="count-tag">9</span></div>
      <div class="search">&#128269; Search patterns…</div>
      <div style="display:flex;gap:6px"><span class="btn small">+ New</span><span class="btn small">Preview &#9654;</span>
      \${narrow ? '<button type="button" class="btn small" id="bank-close">Close</button>' : ''}
      <span style="margin-left:auto;color:var(--muted)">\${narrow ? 'closes after drop' : 'pinned'}</span></div>
      \${narrow ? '<div class="drawer-hint">Drop inserts between blocks. Escape or Close returns focus to Banks.</div>' : ''}
    </div>
    <div class="bank-title"><span>Pulse</span><span>sort: use</span></div>
    \${bankItem('lead_a', 'ch1', 16, 4, P.lead_a)}
    \${bankItem('lead_b', 'ch1', 16, 2, P.lead_b)}
    \${bankItem('lead_c', 'ch1', 16, 0, P.lead_b.slice().reverse())}
    \${bankItem('harm_a', 'ch2', 16, 4, P.harm_a)}
    <div class="bank-title"><span>Wave</span></div>
    \${bankItem('bass_a', 'ch3', 32, 3, P.bass_a)}
    <div class="bank-title"><span>Noise</span></div>
    \${bankItem('drum_4', 'ch4', 4, 4, P.drum_4)}
    \${bankItem('drum_fill', 'ch4', 16, 3, P.drum_fill)}
    <div class="bank-title"><span>Any channel</span></div>
    \${bankItem('rest16', '', 16, 2, P.rest16, 'silence')}
  </aside>\`;

const stepEditor = \`
  <section class="step-editor ch1" style="\${narrow ? '' : 'min-height:430px'}">
    <span class="resize-handle" title="Drag to resize"></span>
    \${co(7, 'left:calc(50% + 38px);top:-12px')}
    <div class="se-main">
      <div class="se-head">
        <span class="se-title"><span class="chnum">1</span>lead_a <span style="color: var(--muted); font-weight: 400">· 16 steps · bar 4 on Pulse 1 · linked ×4</span></span>
        <span class="seg" style="position:relative">\${co(8, 'left:-10px;top:-10px')}<span class="on">Alone</span><span>Together</span></span>
        <span class="spacer"></span>
        <span class="btn hw">&#9654; This pattern</span><span class="btn hw">&#9654; Window</span><span class="btn hw lit">&#10227; Loop</span>
      </div>
      <div class="rows">
        <div class="srow ch1"><div class="lab"><span class="chnum">1</span>notes</div>
          <div class="cells" style="position:relative">\${BB.cells(P.lead_a, { selected: 6, fx: { 6: 'vib', 9: 'arp' } })}
          \${co(9, \`left:calc(6 * (var(--cell) + 4px) - 14px);top:-14px\`)}</div></div>
        <div class="srow fx-lane ch1"><div class="lab">FX (view)</div>
          <div class="cells">\${Array.from({ length: 16 }, (_, i) => \`<div class="cell">\${i === 6 ? '<span class="fx-chip">vib 3,6</span>' : i === 9 ? '<span class="fx-chip">arp 4,7</span>' : ''}</div>\`).join('')}</div></div>
      </div>
    </div>
    <div class="parameter-bar sequence-parameters">
      \${co(10, narrow ? 'right:6px;top:6px' : 'left:-10px;top:-10px')}
      <div class="parameter-pages"><span class="parameter-tab on">Note</span><span class="parameter-tab">Vibrato</span><span class="parameter-tab">Arpeggio</span><span class="parameter-tab">Bend</span></div>
      <div class="parameter-target">Writes to <b>this note</b> (step 7, G5)</div>
      <div class="parameters">
        \${BB.noteParameters({ pitch: 'G5', length: 3 })}
      </div>
    </div>
  </section>\`;

document.getElementById('root').innerHTML = \`
<div class="frame \${narrow ? 'narrow' : 'wide'}" style="width:\${W}px;height:\${H}px">
  <div class="app">
    <header class="topbar">
      <div class="row toolbar-row">
        <span class="logo">BEATBAX</span><span class="file hide-narrow">crypt_of_fallen_kings.bax</span>
        <span class="spacer"></span>
        \${BB.channelsTool()}
        <span class="btn small">Visualizer</span><span class="btn small">Help</span><span class="btn small hide-narrow">Copilot</span>
      </div>
      <div class="row transport-row">
        <span class="seg"><span class="on">Visual</span><span>Code</span></span>
        <span class="seg pages" style="position:relative">\${co(1, 'left:-10px;top:-10px')}
          <span><span class="num">1</span>Song</span><span class="on"><span class="num">2</span>Sequence</span><span><span class="num">3</span>Pattern</span><span><span class="num">4</span>Instrument</span><span><span class="num">5</span>Mix</span></span>
        <span class="spacer"></span>
        <span class="btn hw">&#9632;</span><span class="btn hw lit">&#9654;</span><span class="btn hw">&#10227;</span>
        <span class="hide-narrow" style="color:var(--muted)">140 BPM · Game Boy</span>
        <span class="btn small hide-narrow">&#9889; Live off</span>
      </div>
    </header>
    <div class="body">
      \${narrow ? '<div style="width:0"></div>' : drawer}
      <div class="main">
        <div class="grid-wrap">
          <div class="sequence-context"><span class="tag">Opened from Song</span><span class="trail">Chorus › mel ›</span><b>lead_hook</b><span class="spacer"></span><span class="btn small">← Song</span></div>
          <div class="grid-tools">
            \${narrow ? '<button type="button" class="btn small" id="bank-toggle" aria-controls="bank-drawer" aria-expanded="' + drawerOverlay + '">' + co(2, 'left:-10px;top:-10px') + '&#9776; Banks</button>' : '<span class="btn small" style="position:relative">' + co(2, 'left:-10px;top:-10px') + '&#9776; Banks</span>'}
            <span>Patterns within the selected sequence</span><span class="spacer"></span>
            <span class="btn small lit" style="position:relative">\${co(6, 'left:-10px;top:-10px')}Follow: on (scroll)</span>
            <span class="btn small">Zoom: Auto</span>
          </div>
          <div class="ruler">\${ruler}</div>
          \${laneHTML}
          \${narrow ? '' : co(3, \`left:\${152 + 12 + 32 * stepPx - 30}px;top:66px\`)}
          \${narrow ? '' : co(4, \`left:\${152 + 12 + 16 * stepPx - 30}px;top:126px\`)}
          \${co(5, \`left:\${152 + 12 + 64 * stepPx - 30}px;top:66px\`)}
        </div>
        \${stepEditor}
      </div>
    </div>
  </div>
  \${narrow ? '<div class="scrim"' + (drawerOverlay ? '' : ' hidden') + '></div>' + drawer : ''}
</div>
<div class="caption" style="width:\${W}px">
  <span><b>01 Sequence page</b> · \${W} × \${H}\${drawerOverlay ? ' · drawer overlays and closes after a drop' : narrow ? ' · drawer closed' : ' · drawer pushes the workspace'} · drawer rows amended 2027-01-01 (spec 128 round 3): single usage slot (amber Unused) + count tag</span>
  <span class="legend">
  <span data-n="1">pages in shared order</span><span data-n="2">Pattern Bank only; Song opens a selected sequence here</span><span data-n="3">linked block (dashed, &#9901;)</span>
    <span data-n="4">silence: dim + hatch</span><span data-n="5">selected block: white outline, no text buttons</span>
    <span data-n="6">auto-follow scroll only</span><span data-n="7">resize handle</span><span data-n="8">edit scope</span>
    <span data-n="9">selected note with FX</span><span data-n="10">contextual parameter bar + target</span></span>
</div>\`;
if (narrow) {
  const drawer = document.getElementById('bank-drawer');
  const scrim = document.querySelector('.scrim');
  const toggle = document.getElementById('bank-toggle');
  const close = document.getElementById('bank-close');
  const setOpen = (open) => {
    drawer.hidden = !open;
    scrim.hidden = !open;
    drawer.setAttribute('aria-hidden', String(!open));
    toggle.setAttribute('aria-expanded', String(open));
    if (open) close.focus();
    else toggle.focus();
  };
  toggle.addEventListener('click', () => setOpen(drawer.hidden));
  close.addEventListener('click', () => setOpen(false));
  scrim.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !drawer.hidden) setOpen(false);
  });
}
`,
};
