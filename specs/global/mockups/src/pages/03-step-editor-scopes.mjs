// Source for generated `03-step-editor-scopes.html` — edit here, then run `node generate.mjs`.
export default {
  slug: "03-step-editor-scopes",
  title: "117 mockup 03 \u2014 Step editor scopes",
  widths: ["1920"],
  style: `  :root { --cell: 40px; }
  .sheet { width: 1920px; padding: 16px; display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .panel { position: relative; background: var(--panel); border: 1px solid var(--edge); border-radius: 10px; padding: 12px 14px 16px; }
  .panel.span2 { grid-column: span 2; }
  .panel h3 { margin: 0 0 10px; font-size: 13px; display: flex; gap: 10px; align-items: center; }
  .panel h3 small { color: var(--muted); font-weight: 400; }
  .srow { grid-template-columns: 130px 1fr; }
  .srow .lab small { color: var(--dim); display: block; }
  .rowwrap { position: relative; display: inline-block; justify-self: start; }
  .note { color: var(--muted); font-size: 11px; margin-top: 10px; }
  .knobbar.inline { width: auto; border: 1px solid var(--edge); border-radius: 8px; margin-top: 12px; }
`,
  script: `
const P = BB.PAT, co = BB.co, cellPx = 40;
const ghosts = [{ ch: 'ch2', tokens: P.harm_a }, { ch: 'ch3', tokens: P.bass_a }, { ch: 'ch4', tokens: P.drum_4 }];

const row = (ch, n, label, cellsHTML, { ro = false, sub = '', extra = '' } = {}) => \`
  <div class="srow \${ch}">
    <div class="lab"><span class="chnum">\${n}</span><span>\${label}\${sub ? \`<small>\${sub}</small>\` : ''}</span></div>
    <div class="rowwrap"><div class="cells \${ro ? 'ro' : ''}" style="position:relative">\${cellsHTML}\${extra}</div></div>
  </div>\`;

const fxLane = (map) => \`
  <div class="srow fx-lane ch1"><div class="lab" style="padding-left:22px">FX <small>view of note effects</small></div>
  <div class="cells">\${Array.from({ length: 16 }, (_, i) => \`<div class="cell">\${map[i] ? \`<span class="fx-chip">\${map[i]}</span>\` : ''}</div>\`).join('')}</div></div>\`;

const scopeSeg = (on) => \`<span class="seg">\${['Alone', 'Alone + ghosts', 'Together'].map((s) => \`<span class="\${s === on ? 'on' : ''}">\${s}</span>\`).join('')}</span>\`;

const alone = \`
  <div class="panel">
    <h3>\${co(1, 'position:static')} \${scopeSeg('Alone')} <small>lead_a · 16 steps · only this pattern</small></h3>
    <div class="rows">
      \${row('ch1', 1, 'lead_a', BB.cells(P.lead_a, { selected: 6, fx: { 6: 'vib', 9: 'arp' } }), { sub: 'editable' })}
      \${fxLane({ 6: 'vib 3,6', 9: 'arp 4,7' })}
    </div>
    <div class="knobbar inline ch1">
      <div class="kb-tabs"><span>NOTE</span><span class="on">VIB</span><span>ARP</span><span>BEND</span><span style="margin-left:6px">SOUND</span><span>SWEEP</span></div>
      <div class="kb-target">Writes to <b>this note</b> (step 7, G5) · inline effect</div>
      <div class="knobs">\${BB.knob('Depth', '3', .3, 'this note', 'active')}\${BB.knob('Rate', '6', .4, 'this note')}\${BB.knob('Wave', 'sine', 0, 'detents')}\${BB.knob('Delay', '0', 0, 'this note')}</div>
    </div>
  </div>\`;

const aloneGhosts = \`
  <div class="panel">
    <h3>\${co(2, 'position:static')} \${scopeSeg('Alone + ghosts')} <small>other channels drawn faintly at the foot of each cell</small></h3>
    <div class="rows">
      \${row('ch1', 1, 'lead_a', BB.cells(P.lead_a, { selected: 6, fx: { 6: 'vib', 9: 'arp' }, ghosts }), { sub: 'editable' })}
      \${fxLane({ 6: 'vib 3,6', 9: 'arp 4,7' })}
    </div>
    <div class="note">Ghosts: <span style="color:var(--ch2)">harm_a</span>, <span style="color:var(--ch3)">bass_a</span>, <span style="color:var(--ch4)">drum_4</span> — note-ons only, never selectable. Toggle per channel by clicking the channel number.</div>
  </div>\`;

const together16 = \`
  <div class="panel span2">
    <h3>\${co(3, 'position:static')} \${scopeSeg('Together')} <small>window = tethered block (bar 4, 16 steps)</small>
      <span class="spacer"></span><span class="seg"><span class="on">Window: block</span><span>Cycle (LCM 32)</span></span>
      <span class="btn hw">&#9654; This pattern</span><span class="btn hw lit">&#9654; Window &#10227;</span></h3>
    <div class="rows">
      \${row('ch1', 1, 'lead_a', BB.cells(P.lead_a, { selected: 6, fx: { 6: 'vib', 9: 'arp' } }), { sub: 'selected · editable' })}
      \${row('ch2', 2, 'harm_a', BB.cells(P.harm_a), { ro: true, sub: 'click row to edit' })}
      \${row('ch3', 3, 'bass_a', BB.cells(P.bass_a.slice(0, 16)), { ro: true, sub: '32 steps, cut by window', extra: \`<span class="marker-cont" style="right:-170px">&#9656; continues 16 more \${co(4, 'position:static;display:inline-grid')}</span>\` })}
      \${row('ch4', 4, 'drum_4', BB.cells(P.drum_4, { window: 16 }), { ro: true, sub: '4 steps, 3 repeat passes', extra: BB.restartMarkers(4, 16, cellPx) + co(5, \`left:\${4 * 44 - 10}px;top:-30px\`) })}
    </div>
    <div class="note">Only the first pass of the selected pattern is editable. Repeat passes are hatched and cannot be selected; &#8635; marks where a row starts again. <code>:rev</code> / <code>:rot</code> rows stay read-only; <code>:oct</code> rows are editable with a pitch-offset notice.</div>
  </div>\`;

const cycle = \`
  <div class="panel">
    <h3>\${co(6, 'position:static')} \${scopeSeg('Together')} <small>Cycle window: LCM of 16, 16, 32, 4 = 32 steps, wrapped in rows of 16</small></h3>
    <div class="rows">
      \${row('ch1', 1, 'lead_a', BB.cells(P.lead_a, { window: 32, selected: 6 }), { sub: 'pass 2 is a repeat' })}
      \${row('ch3', 3, 'bass_a', BB.cells(P.bass_a, { window: 32 }), { ro: true, sub: 'full length' })}
      \${row('ch4', 4, 'drum_4', BB.cells(P.drum_4, { window: 32 }), { ro: true, sub: '8 passes', extra: BB.restartMarkers(4, 32, cellPx) })}
    </div>
    <div class="note">Cycle is capped (for example 64 steps). Lengths 7 and 16 would need 112 steps: BeatBax falls back to the block window and says why.</div>
  </div>\`;

const paging = \`
  <div class="panel">
    <h3>\${co(7, 'position:static')} \${scopeSeg('Alone')} <small>bass_a · 32 steps · pages of 16 (desktop wraps; FM-1 pages)</small></h3>
    <div class="rows">
      \${row('ch3', 3, 'bass_a', BB.cells(P.bass_a, { selected: 20 }), { sub: 'steps 1–16 / 17–32' })}
    </div>
    <div class="note">Pattern length stays variable. A 4-step pattern shows 4 live cells and repeat passes; a 32-step pattern shows two rows of 16.</div>
    <div class="knobbar inline ch3">
      <div class="kb-tabs"><span class="on">NOTE</span><span>VIB</span><span>ARP</span><span>BEND</span><span style="margin-left:6px">SOUND</span></div>
      <div class="kb-target">Writes to <b>this note</b> (step 21, A2)</div>
      <div class="knobs">\${BB.knob('Pitch', 'A2', .25, 'this note', 'active')}\${BB.knob('Length', '4', .3, 'this note')}\${BB.knob('Inst', 'bass', .3, 'pick')}\${BB.knob('Pan', 'C', .5, 'this note')}</div>
    </div>
  </div>\`;

document.getElementById('root').innerHTML = \`
<div class="frame" style="width:1920px">
  <div class="sheet">\${alone}\${aloneGhosts}\${together16}\${cycle}\${paging}</div>
</div>
\${BB.caption('03 Step editor scopes · 1920 wide', ['Alone with selected note and FX lane; VIB knob page', 'Alone + ghosts', 'Together, window = tethered block', 'continues marker for a longer pattern', 'loop-restart markers for a shorter pattern', 'optional Cycle window (capped)', 'pages of 16 for a 32-step pattern'])}\`;
`,
};
