// Source for generated `03-step-editor-scopes.html` — edit here, then run `node generate.mjs`.
export default {
  slug: "03-step-editor-scopes",
  title: 'Desktop Mockup 03 - Step Editor Scopes',
  widths: ['1024', '1280', '1920'],
  style: `  :root { --cell: 40px; }
  .sheet { width: 100%; max-width: 1920px; padding: 16px; display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  @media (max-width: 1440px) { .sheet { grid-template-columns: 1fr; } }
  .panel { position: relative; background: var(--panel); border: 1px solid var(--edge); border-radius: 10px; padding: 12px 14px 16px; }
  .panel.span2 { grid-column: 1 / -1; }
  .panel h3 { margin: 0 0 10px; font-size: 13px; display: flex; gap: 10px; align-items: center; }
  .panel h3 small { color: var(--muted); font-weight: 400; }
  .srow { grid-template-columns: 130px 1fr; }
  .srow .lab small { color: var(--dim); display: block; }
  .step-ruler { display: grid; grid-template-columns: 130px 1fr; gap: 8px; margin-bottom: 4px; }
  .step-ruler-track { display: grid; grid-template-columns: repeat(16, var(--cell)); gap: 4px; }
  .step-ruler-track span { color: var(--muted); font-size: 10px; text-align: center; }
  .rowwrap { position: relative; display: inline-block; justify-self: start; }
  .note { color: var(--muted); font-size: 11px; margin-top: 10px; }
   .parameter-bar.inline { margin-top: 12px; }
`,
  script: `
const width = Number(new URLSearchParams(location.search).get('w') || 1920);
const P = BB.PAT, co = BB.co, cellPx = 40;
const stepRuler = (count) => \`
  <div class="step-ruler"><span></span><div class="step-ruler-track">\${Array.from({ length: count }, (_, i) => \`<span>\${i + 1}</span>\`).join('')}</div></div>\`;

const row = (ch, n, label, cellsHTML, { ro = false, sub = '', extra = '' } = {}) => \`
  <div class="srow \${ch}">
    <div class="lab"><span class="chnum">\${n}</span><span>\${label}\${sub ? \`<small>\${sub}</small>\` : ''}</span></div>
    <div class="rowwrap"><div class="cells \${ro ? 'ro' : ''}" style="position:relative">\${cellsHTML}\${extra}</div></div>
  </div>\`;

const fxLane = (map) => \`
  <div class="srow fx-lane ch1"><div class="lab" style="padding-left:22px">FX <small>view of note effects</small></div>
  <div class="cells">\${Array.from({ length: 16 }, (_, i) => \`<div class="cell">\${map[i] ? \`<span class="fx-chip">\${map[i]}</span>\` : ''}</div>\`).join('')}</div></div>\`;

const scopeSeg = (on) => \`<span class="seg">\${['Alone', 'Together'].map((s) => \`<span class="\${s === on ? 'on' : ''}">\${s}</span>\`).join('')}</span>\`;

const alone = \`
  <div class="panel">
    <h3>\${co(1, 'position:static')} \${scopeSeg('Alone')} <small>lead_a · 16 steps · only this pattern</small></h3>
    <div class="rows">
      \${stepRuler(16)}
      \${row('ch1', 1, 'lead_a', BB.cells(P.lead_a, { selected: 6, fx: { 6: 'vib', 9: 'arp' } }), { sub: 'editable' })}
      \${fxLane({ 6: 'vib 3,6', 9: 'arp 4,7' })}
    </div>
    <div class="parameter-bar inline ch1">
      <div class="parameter-pages"><span class="parameter-tab">Note</span><span class="parameter-tab on">Vibrato</span><span class="parameter-tab">Arpeggio</span><span class="parameter-tab">Bend</span></div>
      <div class="parameter-target">Writes to <b>this note</b> (step 7, G5) · inline effect</div>
      <div class="parameters">\${BB.vibratoParameters(3, 6)}</div>
    </div>
  </div>\`;

const together16 = \`
  <div class="panel span2">
    <h3>\${co(2, 'position:static')} \${scopeSeg('Together')} <small>window = tethered block (bar 4, 16 steps)</small>
      <span class="spacer"></span><span class="seg"><span class="on">Window: block</span><span>Cycle (LCM 32)</span></span>
      <span class="btn hw">&#9654; This pattern</span><span class="btn hw lit">&#9654; Window &#10227;</span></h3>
    <div class="rows">
      \${stepRuler(16)}
      \${row('ch1', 1, 'lead_a', BB.cells(P.lead_a, { selected: 6, fx: { 6: 'vib', 9: 'arp' } }), { sub: 'selected · editable' })}
      \${row('ch2', 2, 'harm_a', BB.cells(P.harm_a), { ro: true, sub: 'click row to edit' })}
      \${row('ch3', 3, 'bass_a', BB.cells(P.bass_a.slice(0, 16)), { ro: true, sub: '32 steps, cut by window', extra: \`<span class="marker-cont" style="right:-170px">&#9656; continues 16 more \${co(3, 'position:static;display:inline-grid')}</span>\` })}
      \${row('ch4', 4, 'drum_4', BB.cells(P.drum_4, { window: 16 }), { ro: true, sub: '4 steps, 3 repeat passes', extra: BB.restartMarkers(4, 16, cellPx) + co(4, \`left:\${4 * 44 - 10}px;top:-30px\`) })}
    </div>
    <div class="note">Only the first pass of the selected pattern is editable. Repeat passes are hatched and cannot be selected; &#8635; marks where a row starts again. <code>:rev</code> / <code>:rot</code> rows stay read-only; <code>:oct</code> rows are editable with a pitch-offset notice.</div>
  </div>\`;

const cycle = \`
  <div class="panel">
    <h3>\${co(5, 'position:static')} \${scopeSeg('Together')} <small>Cycle window: LCM of 16, 16, 32, 4 = 32 steps, wrapped in rows of 16</small></h3>
    <div class="rows">
      \${stepRuler(32)}
      \${row('ch1', 1, 'lead_a', BB.cells(P.lead_a, { window: 32, selected: 6 }), { sub: 'pass 2 is a repeat' })}
      \${row('ch3', 3, 'bass_a', BB.cells(P.bass_a, { window: 32 }), { ro: true, sub: 'full length' })}
      \${row('ch4', 4, 'drum_4', BB.cells(P.drum_4, { window: 32 }), { ro: true, sub: '8 passes', extra: BB.restartMarkers(4, 32, cellPx) })}
    </div>
    <div class="note">Cycle is capped (for example 64 steps). Lengths 7 and 16 would need 112 steps: BeatBax falls back to the block window and says why.</div>
  </div>\`;

const paging = \`
  <div class="panel">
    <h3>\${co(6, 'position:static')} \${scopeSeg('Alone')} <small>bass_a · 32 steps · pages of 16 (desktop wraps; FM-1 pages)</small></h3>
    <div class="rows">
      \${stepRuler(32)}
      \${row('ch3', 3, 'bass_a', BB.cells(P.bass_a, { selected: 20 }), { sub: 'steps 1–16 / 17–32' })}
    </div>
    <div class="note">Pattern length stays variable. A 4-step pattern shows 4 live cells and repeat passes; a 32-step pattern shows two rows of 16.</div>
    <div class="parameter-bar inline ch3">
      <div class="parameter-pages"><span class="parameter-tab on">Note</span><span class="parameter-tab">Vibrato</span><span class="parameter-tab">Arpeggio</span><span class="parameter-tab">Bend</span></div>
      <div class="parameter-target">Writes to <b>this note</b> (step 21, G2)</div>
      <div class="parameters">\${BB.noteParameters({ pitch: 'G2', length: 4 })}</div>
    </div>
  </div>\`;

document.getElementById('root').innerHTML = \`
<div class="frame" style="width:\${width}px">
  <div class="sheet">\${alone}\${paging}\${together16}\${cycle}</div>
</div>
\${BB.caption('03 Step editor scopes · ' + width + ' wide', ['Alone with selected note, FX lane and Vibrato parameters', 'Together, window = tethered block', 'continues marker for a longer pattern', 'loop-restart markers for a shorter pattern', 'optional Cycle window (capped)', 'pages of 16 for a 32-step pattern'])}\`;
`,
};
