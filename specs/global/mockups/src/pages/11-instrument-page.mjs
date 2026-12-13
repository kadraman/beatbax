// Source for generated `11-instrument-page.html` — Visual Mode Instrument page.
export default {
  slug: '11-instrument-page',
  title: '122 mockup 11 — Visual Instrument page',
  widths: ['1920', '1024'],
  style: `
  .inst { display: grid; grid-template-columns: 300px 1fr; gap: 14px; padding: 14px; min-height: 0; }
  .inst-list { display: flex; flex-direction: column; gap: 6px; overflow: hidden; }
  .inst-item { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 6px; background: var(--panel-2); border-left: 4px solid var(--ch, var(--dim)); font-size: 12px; color: var(--text); }
  .inst-item.sel { border-color: var(--accent); border-left-color: var(--ch, var(--dim)); box-shadow: 0 0 0 1px var(--accent); }
  .inst-item .m { margin-left: auto; color: var(--muted); font-size: 10px; }
  .inst-editor { display: grid; grid-template-rows: auto 1fr auto; gap: 12px; min-height: 0; }
  .inst-head { display: flex; align-items: center; gap: 10px; }
  .inst-head h3 { margin: 0; font-size: 14px; color: var(--text); }
  .wave { background: var(--bb-color-surface-sunken); border: 1px solid var(--edge); border-radius: 8px; padding: 10px; display: grid; grid-template-columns: repeat(32, 1fr); gap: 2px; height: 120px; align-items: end; }
  .wave i { background: var(--accent); border-radius: 1px; opacity: .9; }
  .env { display: grid; grid-template-columns: repeat(16, 1fr); gap: 2px; height: 70px; align-items: end; background: var(--bb-color-surface-sunken); border: 1px solid var(--edge); border-radius: 8px; padding: 8px; }
  .env i { background: var(--ch3, var(--ch)); border-radius: 1px; }
  .knobs4 { display: grid; grid-template-columns: repeat(4, 90px); gap: 8px; justify-content: start; }
`,
  script: `
const items = [
  ['ch1', 1, 'lead', 'used ×4', true],
  ['ch2', 2, 'harm', 'used ×2', false],
  ['ch3', 3, 'bass', 'used ×2', false],
  ['ch4', 4, 'drums', 'used ×3', false],
].map(([ch, n, name, meta, sel]) => '<div class="inst-item' + (sel ? ' sel' : '') + ' ch' + n + '"><b>' + name + '</b><span class="m">' + meta + '</span></div>').join('');

const wave = Array.from({ length: 32 }, (_, i) => {
  const h = [40, 65, 90, 100, 85, 60, 35, 20, 30, 55, 80, 95, 70, 45, 25, 15, 35, 60, 85, 100, 90, 65, 40, 20, 10, 25, 50, 75, 95, 80, 55, 30][i];
  return '<i style="height:' + h + '%"></i>';
}).join('');
const env = [10, 30, 55, 75, 90, 100, 95, 80, 65, 55, 45, 35, 28, 22, 18, 14].map(h => '<i style="height:' + h + '%"></i>').join('');

document.getElementById('root').innerHTML = \`
<div class="frame" style="width:1920px">
  \${BB.topbar('Instrument')}
  <div class="app" style="height:940px;grid-row:2">
    <div class="bb-visual-pages" style="padding:6px 8px;border-bottom:1px solid var(--edge)">
      <span class="bb-visual-pages__tab">Song</span><span class="bb-visual-pages__tab">Sequence</span><span class="bb-visual-pages__tab">Pattern</span><span class="bb-visual-pages__tab bb-visual-pages__tab--active">Instrument</span><span class="bb-visual-pages__tab">Mix</span>
    </div>
    <div class="inst">
      <div>
        <div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:1px;padding:4px 2px">INSTRUMENTS</div>
        <div class="inst-list">\${items}</div>
      </div>
      <div class="inst-editor">
        <div class="inst-head"><span class="chnum ch1" style="display:inline-grid;place-items:center;width:20px;height:20px;border-radius:4px;background:var(--ch1);color:var(--ink-on-channel);font-weight:800">1</span><h3>lead — Pulse 1 instrument</h3><span class="tag">wave</span><span class="tag gen">arpeggio</span><span class="spacer"></span><span class="btn small">Test</span><span class="btn small">Save to bank</span></div>
        <div>
          <div style="font-size:11px;color:var(--muted);margin-bottom:6px">WAVEFORM (32 steps)</div>
          <div class="wave">\${wave}</div>
          <div style="font-size:11px;color:var(--muted);margin:10px 0 6px">ENVELOPE</div>
          <div class="env">\${env}</div>
        </div>
        <div class="knobs4">
          \${BB.knob('DUTY', '50%', 0.5)}
          \${BB.knob('SWEEP', '0', 0.0)}
          \${BB.knob('VIB DEPTH', '3', 0.2, 'note')}
          \${BB.knob('VIB RATE', '6', 0.4, 'note')}
        </div>
      </div>
    </div>
  </div>
</div>
\${BB.caption('11 Instrument page (Visual) · 1920', ['instrument list with per-channel colour', 'waveform + envelope editors', 'contextual knob bar (same component as Pattern page)', 'page switcher with Instrument active'])}
\`;
`,
};
