// Source for generated `06-knob-bar.html` — edit here, then run `node generate.mjs`.
export default {
  slug: "06-knob-bar",
  title: "117 mockup 06 \u2014 Knob bar",
  widths: ["1920"],
  style: `  .sheet { width: 1920px; padding: 16px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; align-items: start; }
  .card { position: relative; }
  .card h3 { margin: 0 0 8px; font-size: 13px; display: flex; gap: 8px; align-items: center; }
  .card h3 small { color: var(--muted); font-weight: 400; }
  .knobbar { width: auto; border: 1px solid var(--edge); border-radius: 10px; }
  .sel { display: flex; gap: 6px; align-items: center; margin-bottom: 10px; color: var(--muted); font-size: 11px; }
  .sel .cell { --cell: 30px; width: 30px; height: 30px; }
  .table { grid-column: span 4; background: var(--panel); border: 1px solid var(--edge); border-radius: 10px; padding: 12px 14px; }
  table { border-collapse: collapse; width: 100%; }
  th, td { text-align: left; padding: 5px 8px; border-bottom: 1px solid var(--edge); font-size: 11px; }
  th { color: var(--muted); font-weight: 400; }
  .pop { position: static; width: auto; margin-top: 10px; }
`,
  script: `
const co = BB.co, K = BB.knob;
const tabs = (on, inst = false) => \`<div class="kb-tabs">\${(inst ? ['SOUND', 'SWEEP'] : ['NOTE', 'VIB', 'ARP', 'BEND']).map((t) => \`<span class="\${t === on ? 'on' : ''}">\${t}</span>\`).join('')}\${inst ? '' : '<span style="margin-left:6px">SOUND</span>'}</div>\`;

const pulseNote = \`
  <div class="card ch1">
    <h3>\${co(1, 'position:static')} Pulse note <small>NOTE page</small></h3>
    <div class="knobbar ch1">
      <div class="sel">\${BB.cell('G5', { selected: true })} selected: step 7 of lead_a</div>
      \${tabs('NOTE')}
      <div class="kb-target">Writes to <b>this note</b></div>
      <div class="knobs">\${K('Pitch', 'G5', .62, 'this note')}\${K('Length', '3', .2, 'this note', 'active')}\${K('Inst', 'lead', .4, 'pick')}\${K('Pan', 'C', .5, 'this note')}</div>
      <div class="kb-foot">No volume knob: per-note volume is not expressible in .bax.</div>
    </div>
  </div>\`;

const sharedFx = \`
  <div class="card ch1">
    <h3>\${co(2, 'position:static')} Shared named effect <small>VIB page</small></h3>
    <div class="knobbar ch1">
      <div class="sel">\${BB.cell('C6', { selected: true, fx: 'vib' })} uses effect <b style="color:var(--text)">&lt;wobble&gt;</b></div>
      \${tabs('VIB')}
      <div class="kb-target">Writes to <b>effect wobble</b> · used by 6 notes</div>
      <div class="knobs">\${K('Depth', '4', .4, 'wobble', 'active')}\${K('Rate', '5', .35, 'wobble')}\${K('Wave', 'sine', 0, 'detents')}\${K('Delay', '2', .15, 'wobble')}</div>
      <div class="pop"><h4>Change vibrato depth?</h4><p>Effect <b>wobble</b> is used by 6 notes.</p>
        <div class="acts"><span class="btn">This note only</span><span class="btn lit">All &times;6</span><span class="btn">Cancel</span></div></div>
    </div>
  </div>\`;

const noiseNote = \`
  <div class="card ch4">
    <h3>\${co(3, 'position:static')} Noise note <small>labels change with the channel</small></h3>
    <div class="knobbar ch4">
      <div class="sel">\${BB.cell('C6', { selected: true })} selected: step 1 of drum_fill</div>
      <div class="kb-tabs"><span class="on">NOTE</span><span style="margin-left:6px">SOUND</span></div>
      <div class="kb-target">Writes to <b>this note</b></div>
      <div class="knobs">\${K('Length', '1', .05, 'this note', 'active')}\${K('Pan', 'L', .2, 'this note')}\${K('Inst', 'snare', .6, 'pick')}\${K('—', '', 0, '', 'empty')}</div>
    </div>
  </div>\`;

const pulseInst = \`
  <div class="card ch1">
    <h3>\${co(4, 'position:static')} Pulse instrument <small>SOUND page · Live off</small></h3>
    <div class="knobbar ch1">
      <div class="sel"><span class="chnum" style="background:var(--ch1)">1</span> instrument <b style="color:var(--text)">lead</b> <span class="tag draft">draft</span></div>
      \${tabs('SOUND', true)}
      <div class="kb-target">Writes to <b>instrument lead &times;12</b> (every note that uses it)</div>
      <div class="knobs">\${K('Duty', '50%', .66, 'instrument')}\${K('Volume', '12', .8, 'instrument', 'active')}\${K('Env dir', 'down', 0, 'detents')}\${K('Env per', '3', .43, 'instrument')}</div>
      <div class="kb-foot"><span class="tag draft">Live off</span> changes stay a draft <span class="spacer"></span><span class="btn small lit">Apply</span><span class="btn small">Revert</span></div>
    </div>
  </div>\`;

const table = \`
  <div class="table">
    <h3 style="margin:0 0 8px;font-size:13px">\${co(5, 'position:static;display:inline-grid')} Knob pages (Game Boy). Other chips keep the page names; labels come from the chip editor schema.</h3>
    <table>
      <tr><th>Selection</th><th>Page</th><th>K1</th><th>K2</th><th>K3</th><th>K4</th><th>Writes to</th></tr>
      <tr><td>Pulse or wave note</td><td>NOTE</td><td>Pitch</td><td>Length</td><td>Instrument</td><td>Pan</td><td>note token</td></tr>
      <tr><td>Pulse or wave note</td><td>VIB</td><td>Depth</td><td>Rate</td><td>Waveform</td><td>Delay</td><td>note effect</td></tr>
      <tr><td>Pulse or wave note</td><td>ARP</td><td>Offset 1</td><td>Offset 2</td><td>Offset 3</td><td>—</td><td>note effect</td></tr>
      <tr><td>Pulse or wave note</td><td>BEND</td><td>Semitones</td><td>Curve</td><td>Delay</td><td>Time / port speed</td><td>note effect</td></tr>
      <tr><td>Noise note</td><td>NOTE</td><td>Length</td><td>Pan</td><td>Instrument</td><td>—</td><td>note token</td></tr>
      <tr><td>Pulse instrument</td><td>SOUND</td><td>Duty</td><td>Volume</td><td>Env direction</td><td>Env period</td><td>instrument</td></tr>
      <tr><td>Pulse 1 instrument</td><td>SWEEP</td><td>Time</td><td>Direction</td><td>Shift</td><td>—</td><td>instrument</td></tr>
      <tr><td>Wave instrument</td><td>SOUND</td><td>Volume (4 detents)</td><td>Shape</td><td>—</td><td>—</td><td>instrument</td></tr>
      <tr><td>Noise instrument</td><td>SOUND</td><td>Width (7 / 15)</td><td>Divisor</td><td>Shift</td><td>Env period</td><td>instrument</td></tr>
      <tr><td>Pattern</td><td>PATTERN</td><td>Length</td><td>Instrument</td><td>—</td><td>—</td><td>pattern / seq item</td></tr>
    </table>
  </div>\`;

document.getElementById('root').innerHTML = \`
<div class="frame" style="width:1920px"><div class="sheet">\${pulseNote}\${sharedFx}\${noiseNote}\${pulseInst}\${table}</div></div>
\${BB.caption('06 Knob bar · 1920 wide', ['pulse note, NOTE page', 'shared named effect asks this note or all', 'noise note relabels the knobs', 'instrument knobs follow Live / Apply', 'page table'])}\`;
`,
};
