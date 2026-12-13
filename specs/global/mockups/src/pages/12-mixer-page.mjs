// Source for generated `12-mixer-page.html` — Visual Mode Mix page (channel mixer, full width).
export default {
  slug: '12-mixer-page',
  title: '122 mockup 12 — Visual Mix page (channel mixer)',
  widths: ['1920', '1024'],
  style: `
  .mix { display: grid; grid-template-rows: auto 1fr; min-height: 0; }
  .mix-head { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-bottom: 1px solid var(--edge); }
  .mix-head h3 { margin: 0; font-size: 13px; color: var(--text); }
  .mix-body { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; padding: 14px; overflow: hidden; align-items: start; }
  .chan { background: var(--panel-2); border: 1px solid var(--edge); border-top: 4px solid var(--ch, var(--dim)); border-radius: 8px; padding: 10px; display: grid; gap: 8px; }
  .chan .top { display: flex; align-items: center; gap: 6px; }
  .chan .nm { font-weight: 700; font-size: 12px; color: var(--text); }
  .chan .ms { margin-left: auto; display: flex; gap: 4px; }
  .chan .ms b { font-size: 9px; padding: 1px 4px; border-radius: 2px; background: var(--panel-3); color: var(--muted); }
  .chan .ms b.on { background: var(--bb-color-status-danger-subtle); color: var(--bb-color-status-danger); }
  .chan .ms b.solo { background: var(--bb-color-status-warning-subtle); color: var(--bb-color-status-warning); }
  .fader { height: 130px; width: 100%; border-radius: 6px; background: var(--bb-color-surface-sunken); border: 1px solid var(--edge); position: relative; }
  .fader .fill { position: absolute; left: 0; right: 0; bottom: 0; background: linear-gradient(to top, var(--ch), color-mix(in srgb, var(--ch) 40%, transparent)); border-radius: 0 0 5px 5px; }
  .fader .cap { position: absolute; left: -3px; right: -3px; height: 10px; border-radius: 3px; background: var(--panel-3); border: 1px solid var(--edge); }
  .chan .row { display: flex; justify-content: space-between; font-size: 10px; color: var(--muted); }
  .chan .pan { height: 6px; border-radius: 3px; background: var(--panel-3); position: relative; }
  .chan .pan i { position: absolute; top: -2px; width: 10px; height: 10px; border-radius: 50%; background: var(--text); }
`,
  script: `
const chans = [
  ['ch1', 1, 'Pulse 1', 'lead', 0.82, -0.2, false, false],
  ['ch2', 2, 'Pulse 2', 'harm', 0.64, 0.1, false, true],
  ['ch3', 3, 'Wave', 'bass', 0.9, 0.0, false, false],
  ['ch4', 4, 'Noise', 'drums', 0.5, 0.3, true, false],
];
const cards = chans.map(([ch, n, nm, inst, vol, pan, muted, solo]) => {
  const pct = Math.round(vol * 100);
  const panLeft = 50 + pan * 50;
  return '<div class="chan ' + ch + '">'
    + '<div class="top"><span class="chnum" style="display:inline-grid;place-items:center;width:20px;height:20px;border-radius:4px;background:var(--' + ch + ');color:var(--ink-on-channel);font-weight:800">' + n + '</span>'
    + '<span class="nm">' + nm + '</span><span class="ms"><b class="' + (muted ? 'on' : '') + '">M</b><b class="solo' + (solo ? ' solo' : '') + '" style="' + (solo ? '' : '') + '">S</b></span></div>'
    + '<div class="row"><span>' + inst + '</span><span>' + pct + '%</span></div>'
    + '<div class="fader"><div class="fill" style="height:' + pct + '%"></div><div class="cap" style="bottom:calc(' + pct + '% - 5px)"></div></div>'
    + '<div class="pan"><i style="left:calc(' + panLeft + '% - 5px)"></i></div>'
    + '<div class="row"><span>L</span><span>' + (pan === 0 ? 'C' : (pan < 0 ? Math.round(-pan * 100) + 'L' : Math.round(pan * 100) + 'R')) + '</span><span>R</span></div>'
    + '</div>';
}).join('');

document.getElementById('root').innerHTML = \`
<div class="frame" style="width:1920px">
  \${BB.topbar('Mix')}
  <div class="app" style="height:940px;grid-row:2">
    <div class="bb-visual-pages" style="padding:6px 8px;border-bottom:1px solid var(--edge)">
      <span class="bb-visual-pages__tab">Song</span><span class="bb-visual-pages__tab">Sequence</span><span class="bb-visual-pages__tab">Pattern</span><span class="bb-visual-pages__tab">Instrument</span><span class="bb-visual-pages__tab bb-visual-pages__tab--active">Mix</span>
    </div>
    <div class="mix">
      <div class="mix-head"><h3>CHANNEL MIXER</h3><span class="tag">4 channels · gameboy</span><span class="spacer"></span><span class="btn small">Unmute all</span><span class="btn small">Reset</span></div>
      <div class="mix-body">\${cards}</div>
    </div>
  </div>
</div>
\${BB.caption('12 Mix page (Visual) · 1920', ['one card per channel, channel colour as top border', 'fader with fill + cap, % readout', 'pan slider with L/C/R', 'M/S per channel, Unmute all / Reset in header'])}
\`;
`,
};
