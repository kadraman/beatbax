// Source for generated `01-sequence-page.html` — edit here, then run `node generate.mjs`.
export default {
  slug: "01-sequence-page",
  title: "117 mockup 01 \u2014 Sequence page",
  widths: ["1024", "1920"],
  style: `  .narrow .step-editor { grid-template-columns: 1fr; }
  .narrow .knobbar { width: auto; border-left: 0; border-top: 1px solid var(--edge); display: grid; grid-template-columns: 170px 1fr; gap: 12px; align-items: center; }
  .narrow .knobbar .knobs { grid-template-columns: repeat(4, 1fr); }
  .narrow .knob .dial { width: 44px; height: 44px; }
  .narrow .knob .dial::before { -webkit-mask: radial-gradient(circle, transparent 24px, var(--text) 25px); mask: radial-gradient(circle, transparent 24px, var(--text) 25px); }
  .narrow .knob .dial::after { height: 16px; }
  .narrow .topbar .row { gap: 8px; }
  .narrow .hide-narrow { display: none; }
  .narrow { --cell: 32px; }
  .wide { --cell: 46px; }
  .wide .cell { font-size: 12px; }
  .scrim { position: absolute; inset: 46px 0 0 0; background: rgba(0,0,0,.35); z-index: 25; }
`,
  script: `
const narrow = new URLSearchParams(location.search).get('w') === '1024';
const W = narrow ? 1024 : 1920, H = narrow ? 768 : 1080;
const P = BB.PAT;
const stepPx = narrow ? 9 : 11;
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
    <div class="lane-head"><span class="chnum">\${l.n}</span><span class="nm">\${l.name}</span><span class="ms"><b>M</b><b>S</b></span></div>
    <div class="lane-body" style="--bar:\${16 * stepPx}px">\${l.blocks.map((b) => BB.block(b, stepPx)).join('')}</div>
  </div>\`).join('');

const bankItem = (name, ch, len, uses, tokens, extra = '') => \`
  <div class="bank-item \${ch} \${extra}">
    <div class="row"><span class="name">\${name}</span>\${uses === 0 ? '<span class="tag unused">Unused</span>' : ''}
    \${extra.includes('silence') ? '<span class="tag sil">silence</span>' : ''}<span class="meta">\${len} st · ×\${uses}</span></div>
    \${BB.mini(tokens)}
  </div>\`;

const drawer = \`
  <aside class="drawer \${narrow ? 'overlay' : ''}">
    <div class="drawer-head">
      <div class="seg"><span class="on">Patterns 9</span><span>Sequences 4</span></div>
      <div class="search">&#128269; Search patterns…</div>
      <div style="display:flex;gap:6px"><span class="btn small">+ New</span><span class="btn small">Preview &#9654;</span>
      <span style="margin-left:auto;color:var(--muted)">\${narrow ? 'closes after drop' : 'pinned'}</span></div>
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

const ghosts = [{ ch: 'ch2', tokens: P.harm_a }, { ch: 'ch3', tokens: P.bass_a }, { ch: 'ch4', tokens: P.drum_fill }];
const stepEditor = \`
  <section class="step-editor ch1" style="\${narrow ? '' : 'min-height:430px'}">
    <span class="resize-handle" title="Drag to resize"></span>
    \${co(7, 'left:calc(50% + 38px);top:-12px')}
    <div class="se-main">
      <div class="se-head">
        <span class="se-title"><span class="chnum">1</span>lead_a <span style="color:var(--muted);font-weight:400">· 16 steps · bar 4 on Pulse 1 · linked ×4</span></span>
        <span class="seg" style="position:relative">\${co(8, 'left:-10px;top:-10px')}<span>Alone</span><span class="on">Alone + ghosts</span><span>Together</span></span>
        <span class="spacer"></span>
        <span class="btn hw">&#9654; This pattern</span><span class="btn hw">&#9654; Window</span><span class="btn hw lit">&#10227; Loop</span>
      </div>
      <div class="rows">
        <div class="srow ch1"><div class="lab"><span class="chnum">1</span>notes</div>
          <div class="cells" style="position:relative">\${BB.cells(P.lead_a, { selected: 6, fx: { 6: 'vib', 9: 'arp' }, ghosts })}
          \${co(9, \`left:calc(6 * (var(--cell) + 4px) - 14px);top:-14px\`)}</div></div>
        <div class="srow fx-lane ch1"><div class="lab">FX (view)</div>
          <div class="cells">\${Array.from({ length: 16 }, (_, i) => \`<div class="cell">\${i === 6 ? '<span class="fx-chip">vib 3,6</span>' : i === 9 ? '<span class="fx-chip">arp 4,7</span>' : ''}</div>\`).join('')}</div></div>
        <div class="srow"><div class="lab">ghosts</div><div style="display:flex;gap:12px;color:var(--muted);font-size:11px">
          <span><i style="display:inline-block;width:10px;height:4px;background:var(--ch2)"></i> harm_a</span>
          <span><i style="display:inline-block;width:10px;height:4px;background:var(--ch3)"></i> bass_a</span>
          <span><i style="display:inline-block;width:10px;height:4px;background:var(--ch4)"></i> drum_fill</span>
          <span>· shown faintly at the foot of each cell, not editable</span></div></div>
      </div>
    </div>
    <div class="knobbar" style="position:relative">
      \${co(10, narrow ? 'right:6px;top:6px' : 'left:-10px;top:-10px')}
      <div>
        <div class="kb-tabs"><span class="on">NOTE</span><span>VIB</span><span>ARP</span><span>BEND</span><span style="margin-left:6px">SOUND</span><span>SWEEP</span></div>
        <div class="kb-target">Writes to <b>this note</b> (step 7, G5)</div>
      </div>
      <div class="knobs">
        \${BB.knob('Pitch', 'G5', .62, 'this note', 'active')}
        \${BB.knob('Length', '3', .2, 'this note')}
        \${BB.knob('Inst', 'lead', .4, 'pick')}
        \${BB.knob('Pan', 'C', .5, 'this note')}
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
          <div class="grid-tools">
            <span class="btn small" style="position:relative">\${co(2, 'left:-10px;top:-10px')}&#9776; Banks</span>
            <span>Sequence page · channel lanes</span><span class="spacer"></span>
            <span class="btn small lit" style="position:relative">\${co(6, 'left:-10px;top:-10px')}Follow: on (scroll)</span>
            <span class="btn small">Zoom: Auto</span>
          </div>
          <div class="ruler">\${ruler}</div>
          \${laneHTML}
          \${narrow ? '' : co(3, \`left:\${120 + 12 + 32 * stepPx - 30}px;top:66px\`)}
          \${narrow ? '' : co(4, \`left:\${120 + 12 + 16 * stepPx - 30}px;top:126px\`)}
          \${co(5, \`left:\${120 + 12 + 64 * stepPx - 30}px;top:66px\`)}
        </div>
        \${stepEditor}
        <div class="vu"><span>MIX</span>
          \${[1, 2, 3, 4].map((n) => \`<span class="m ch\${n}"><span class="chnum" style="width:16px;height:16px;font-size:10px">\${n}</span><span class="bar"><i style="width:\${[70, 45, 60, 80][n - 1]}%"></i></span></span>\`).join('')}
          <span class="spacer"></span><span>mixer collapsed while step editor is tall</span></div>
      </div>
    </div>
  </div>
  \${narrow ? '<div class="scrim"></div>' + drawer : ''}
</div>
<div class="caption" style="width:\${W}px">
  <span><b>01 Sequence page</b> · \${W} × \${H}\${narrow ? ' · drawer overlays and closes after a drop' : ' · drawer pushes the workspace'}</span>
  <span class="legend">
    <span data-n="1">pages in shared order</span><span data-n="2">bank drawer (left)</span><span data-n="3">linked block (dashed, &#9901;)</span>
    <span data-n="4">silence: dim + hatch</span><span data-n="5">selected block: white outline, no text buttons</span>
    <span data-n="6">auto-follow scroll only</span><span data-n="7">resize handle</span><span data-n="8">edit scope</span>
    <span data-n="9">selected note with FX</span><span data-n="10">knob bar page + target</span></span>
</div>\`;
`,
};
