// Source for generated `17-pattern-page.html` — edit here, then run `node generate.mjs`.
// Standalone Pattern page (spec 120): the step editor for one pattern picked from the
// bank drawer — no channel lanes/grid, full-height editor + knob bar, return breadcrumb.

export default {
  slug: '17-pattern-page',
  title: 'Desktop Mockup 17 - Pattern Page (standalone step editor for one pattern)',
  widths: ['1024', '1280', '1920'],
  variants: [
    { suffix: 'together', query: { scope: 'together' }, widths: ['1920'] },
    { suffix: 'pages-32', query: { pat: 'bass_a' }, widths: ['1920'] },
    { suffix: 'drawer-closed', query: { drawer: 'closed' }, widths: ['1024'] },
  ],
  style: `
  .narrow { --cell: 32px; }
  .wide { --cell: 46px; }
  .wide .cell { font-size: 12px; }
  .narrow .topbar .row { gap: 8px; }
  .narrow .hide-narrow { display: none; }
  .pattern-context { display: flex; align-items: center; gap: 8px; margin: 0 0 8px; padding: 6px 10px; border: 1px solid var(--edge); border-radius: 6px; background: var(--panel); font-size: 11px; }
  .pattern-context .trail { color: var(--muted); }
  .step-editor { grid-template-columns: 1fr; align-content: start; border-top: 0; flex: 1; min-height: 0; }
  .main { grid-template-rows: auto auto 1fr; }
  .pattern-parameters { position: relative; width: auto; margin: 0; border-top: 1px solid var(--edge); border-radius: 0; }
  .step-ruler { display: grid; grid-template-columns: 92px 1fr; gap: 8px; margin-bottom: 4px; }
  .step-ruler-track { display: grid; grid-template-columns: repeat(16, var(--cell)); gap: 4px; }
  .step-ruler-track span { color: var(--muted); font-size: 10px; text-align: center; }
  .scrim { position: absolute; inset: 46px 0 0 0; background: rgba(0,0,0,.35); z-index: 25; }
  .scrim[hidden], .drawer[hidden] { display: none; }
  .drawer-hint { color: var(--muted); font-size: 10px; line-height: 1.4; }
`,
  script: `
const query = new URLSearchParams(location.search);
const narrow = query.get('w') === '1024';
const drawerOverlay = narrow && query.get('drawer') !== 'closed';
const W = Number(query.get('w')) || 1920;
const H = ({ 1024: 700, 1280: 900, 1920: 1080 })[W] || 1080;
const P = BB.PAT;
const co = BB.co;
const scope = query.get('scope') || 'alone';
const patName = query.get('pat') || 'lead_a';
const pat = P[patName] || P.lead_a;
const patLen = pat.length;
const isLong = patLen > 16;

const bankItem = (name, ch, len, uses, tokens, extra = '') => \`
  <div class="bank-item \${ch} \${extra}">
    <div class="row"><span class="name">\${name}</span>\${uses === 0 ? '<span class="tag unused">Unused</span>' : ''}
    \${extra.includes('silence') ? '<span class="tag sil">silence</span>' : ''}<span class="meta">\${len} st · ×\${uses}</span></div>
    \${BB.mini(tokens)}
  </div>\`;

const drawer = \`
  <aside class="drawer \${narrow ? 'overlay' : ''}" id="bank-drawer" aria-label="Pattern bank" aria-hidden="\${narrow && !drawerOverlay}"\${narrow && !drawerOverlay ? ' hidden' : ''}>
    <div class="drawer-head">
      <div class="bank-title"><span>Pattern Bank · 9</span></div>
      <div class="search">&#128269; Search patterns…</div>
      <div style="display:flex;gap:6px"><span class="btn small">+ New</span><span class="btn small">Preview &#9654;</span>
      \${narrow ? '<button type="button" class="btn small" id="bank-close">Close</button>' : ''}
      <span style="margin-left:auto;color:var(--muted)">\${narrow ? 'closes after pick' : 'pinned'}</span></div>
      \${narrow ? '<div class="drawer-hint">Pick a pattern to edit it here; Escape or Close returns focus to Banks.</div>' : ''}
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

const ruler = \`<div class="step-ruler"><span></span><div class="step-ruler-track">\${Array.from({ length: patLen }, (_, i) => \`<span>\${i + 1}</span>\`).join('')}</div></div>\`;

const row = (ch, n, label, cellsHTML, o = {}) => \`
  <div class="srow \${ch}">
    <div class="lab"><span class="chnum">\${n}</span><span>\${label}\${o.sub ? \`<small style="color:var(--dim)">\${o.sub}</small>\` : ''}</span></div>
    <div class="cells \${o.ro ? 'ro' : ''}" style="position:relative">\${cellsHTML}</div>
  </div>\`;

const aloneRows = \`<div class="rows">
  \${ruler}
  \${row('ch' + 1, 1, patName, BB.cells(pat, { selected: Math.min(6, patLen - 1), fx: isLong ? {} : { 6: 'vib', 9: 'arp' } }), { sub: 'editable' })}
  \${isLong ? '' : row('ch1 fx-lane', 1, 'FX (view)', \`<div class="cells">\${Array.from({ length: 16 }, (_, i) => \`<div class="cell">\${i === 6 ? '<span class="fx-chip">vib 3,6</span>' : i === 9 ? '<span class="fx-chip">arp 4,7</span>' : ''}</div>\`).join('')}</div>\`)}
</div>\`;

const togetherRows = \`<div class="rows">
  \${ruler}
  \${row('ch1', 1, 'lead_a', BB.cells(P.lead_a, { selected: 6, fx: { 6: 'vib', 9: 'arp' } }), { sub: 'selected · editable' })}
  \${row('ch2', 2, 'harm_a', BB.cells(P.harm_a), { ro: true, sub: 'click row to edit' })}
  \${row('ch3', 3, 'bass_a', BB.cells(P.bass_a.slice(0, 16)), { ro: true, sub: '32 steps, cut by window' })}
  \${row('ch4', 4, 'drum_4', BB.cells(P.drum_4, { window: 16 }), { ro: true, sub: '4 steps, 3 repeat passes' })}
</div>\`;

const rows = scope === 'together' ? togetherRows : aloneRows;

document.getElementById('root').innerHTML = \`
<div class="frame \${narrow ? 'narrow' : 'wide'}" style="width:\${W}px;height:\${H}px">
  <div class="app">
    \${BB.topbar('Pattern')}
    <div class="body">
      \${narrow ? '<div style="width:0"></div>' : drawer}
      <div class="main">
        <div class="grid-tools">
          \${narrow ? '<button type="button" class="btn small" id="bank-toggle" aria-controls="bank-drawer" aria-expanded="' + drawerOverlay + '">' + co(3, 'left:-10px;top:-10px') + '&#9776; Banks</button>' : '<span class="btn small" style="position:relative">' + co(3, 'left:-10px;top:-10px') + '&#9776; Banks</span>'}
          <span>Pick a pattern from the bank to edit it here</span><span class="spacer"></span>
          <span class="btn small">Zoom: Auto</span>
        </div>
        <div class="pattern-context">
          <span class="tag">Opened from Sequence</span><span class="trail">Chorus › mel › lead_hook · bars 1–4</span>
          <b>\${patName}</b><span class="tag">\${patLen} steps</span><span class="tag">Used ×4</span>
          <span class="spacer"></span><span class="btn small">← Sequence</span>
        </div>
        <section class="step-editor ch1">
          <div class="se-main">
            <div class="se-head">
              <span class="se-title"><span class="chnum">1</span>\${patName} <span style="color:var(--muted);font-weight:400">· \${patLen} steps · Used ×4 · linked in 2 sequences</span></span>
              <span class="seg" style="position:relative">\${co(6, 'left:-10px;top:-10px')}<span class="\${scope === 'alone' ? 'on' : ''}">Alone</span><span class="\${scope === 'together' ? 'on' : ''}">Together</span></span>
              <span class="spacer"></span>
              <span class="btn hw">&#9654; This pattern</span><span class="btn hw">&#9654; Window</span><span class="btn hw lit">&#10227; Loop</span>
            </div>
            \${rows}
          </div>
          <div class="parameter-bar pattern-parameters">
            \${co(7, 'right:6px;top:6px')}
            <div class="parameter-pages"><span class="parameter-tab on">Note</span><span class="parameter-tab">Vibrato</span><span class="parameter-tab">Arpeggio</span><span class="parameter-tab">Bend</span></div>
            <div class="parameter-target">Writes to <b>this note</b> (step 7, G5)</div>
            <div class="parameters">\${BB.noteParameters({ pitch: 'G5', length: 3 })}</div>
          </div>
        </section>
      </div>
    </div>
  </div>
  \${narrow ? '<div class="scrim"' + (drawerOverlay ? '' : ' hidden') + '></div>' + drawer : ''}
</div>
<div class="caption" style="width:\${W}px">
  <span><b>17 Pattern page</b> · \${W} × \${H} · \${patName} (\${patLen} steps, \${scope})\${narrow ? ' · drawer overlays' : ' · drawer pinned'}</span>
  <span class="legend">
  <span data-n="1">pages in shared order — Pattern active</span><span data-n="2">distinct job vs Sequence page (mockup 01): step editor for one pattern, no lanes/grid/ruler of blocks</span><span data-n="3">bank drawer is the pattern picker: search, + New, Preview, Used ×N / Unused / silence</span><span data-n="4">pattern identity + return path: name · steps · Used ×N · Opened from Sequence › … › ← Sequence</span><span data-n="5">full-height editor; a 32-step pattern wraps in pages of 16 (pages-32 example)</span><span data-n="6">Alone / Together scopes (together example)</span><span data-n="7">knob bar writes to the selected note</span></span>
</div>\`;

if (narrow) {
  const drawerEl = document.getElementById('bank-drawer');
  const scrim = document.querySelector('.scrim');
  const toggle = document.getElementById('bank-toggle');
  const close = document.getElementById('bank-close');
  const setOpen = (open) => {
    drawerEl.hidden = !open;
    scrim.hidden = !open;
    drawerEl.setAttribute('aria-hidden', String(!open));
    if (toggle) toggle.setAttribute('aria-expanded', String(open));
    if (open && close) close.focus();
    else if (toggle) toggle.focus();
  };
  if (toggle) toggle.addEventListener('click', () => setOpen(drawerEl.hidden));
  if (close) close.addEventListener('click', () => setOpen(false));
  scrim.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !drawerEl.hidden) setOpen(false);
  });
}
`,
};
