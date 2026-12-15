// Source for generated `14-visualizer-fullscreen.html` — edit here, then run `node generate.mjs`.
// Fullscreen waveform visualizer, opened from the Visualizer button in the app bar (mockup 01).

export default {
  slug: '14-visualizer-fullscreen',
  title: 'Desktop Mockup 14 - Fullscreen Visualizer (waveform) from the Visualizer Button',
  widths: ['1024', '1280', '1920'],
  style: `
  .viz-demo .app { height: 100%; grid-template-rows: 84px 1fr auto; }
  .viz-workspace { padding: 24px; color: var(--muted); overflow: hidden; }
  .viz-workspace h1 { margin: 0 0 6px; color: var(--text); font-size: 20px; }
  .viz-fullscreen { position: absolute; inset: 0; z-index: 60; display: grid; grid-template-rows: auto 1fr auto; background: var(--bb-color-surface-sunken); color: var(--text); }
  .viz-head { display: flex; align-items: center; gap: 12px; padding: 10px 16px; border-bottom: 1px solid var(--edge); background: var(--panel); }
  .viz-head .t { font-weight: 700; }
  .viz-head .pos { color: var(--muted); font: var(--font-mono); font-size: 12px; }
  .viz-head .spacer { flex: 1; }
  .viz-body { position: relative; display: grid; align-content: center; gap: 10px; padding: 18px 22px; min-height: 0; }
  .viz-row { display: grid; grid-template-columns: 150px 1fr; align-items: center; gap: 12px; }
  .viz-row .lab { display: flex; align-items: center; gap: 8px; color: var(--muted); font-size: 12px; }
  .viz-trace { height: 52px; border: 1px solid var(--edge); border-radius: 8px; background: var(--bg); overflow: hidden; }
  .viz-trace svg { width: 100%; height: 100%; display: block; }
  .viz-trace path { fill: none; stroke: var(--ch); stroke-width: 1.5; vector-effect: non-scaling-stroke; opacity: .9; }
  .viz-playhead { position: absolute; top: 12px; bottom: 12px; width: 2px; background: var(--accent); opacity: .85; z-index: 5; }
  .viz-foot { display: flex; align-items: center; gap: 14px; padding: 8px 16px; border-top: 1px solid var(--edge); background: var(--panel); color: var(--muted); font-size: 11px; }
  @media (max-width: 1099px) { .viz-row { grid-template-columns: 104px 1fr; } .viz-trace { height: 40px; } }
`,
  script: `
const query = new URLSearchParams(location.search);
const width = Number(query.get('w') || 1920);
const height = ({ 1024: 700, 1280: 900, 1920: 1080 })[width] || 1080;
const co = BB.co;

const traces = {
  1: 'M0 26L20 26L30 8 44 44 58 26L96 26L108 12 122 40 136 26L180 26L192 16 206 36 220 26L268 26L280 10 294 42 308 26L356 26L368 18 382 34 396 26L444 26L456 14 470 38 484 26L532 26L544 20 558 32 572 26L600 26',
  2: 'M0 26L24 26L36 14 50 38 64 26L104 26L116 18 130 34 144 26L188 26L200 10 214 42 228 26L272 26L284 16 298 36 312 26L356 26L368 22 382 30 396 26L440 26L452 12 466 40 480 26L524 26L536 18 550 34 564 26L600 26',
  3: 'M0 26Q15 2 30 26T60 26T90 26T120 26T150 26T180 26T210 26T240 26T270 26T300 26T330 26T360 26T390 26T420 26T450 26T480 26T510 26T540 26T570 26T600 26',
  4: 'M0 26L8 6 14 44 22 12 30 40 38 8 46 42 54 14 62 38 70 10 78 40 86 16 94 36 102 12 110 42 118 18 126 34 134 10 142 40 150 20 158 32 166 14 174 38 182 22 190 30 198 16 206 36 214 12 222 42 230 24 238 32 246 18 254 34 262 26L600 26',
};
const channels = [
  { id: 1, name: 'Pulse 1' },
  { id: 2, name: 'Pulse 2' },
  { id: 3, name: 'Wave' },
  { id: 4, name: 'Noise' },
];

document.getElementById('root').innerHTML = \`
<div class="frame desktop-demo viz-demo" style="width:\${width}px;height:\${height}px">
  <div class="app">
    \${BB.topbar('Sequence')}
    <main class="viz-workspace">
      <h1>Sequence</h1>
      <p>Chorus › mel › lead_hook — the workspace stays behind the visualizer; playback continues.</p>
    </main>
    <footer class="mock-status" role="status">Playing · 140 BPM · Game Boy<span>bar 12 · beat 3</span></footer>
  </div>
  <div class="viz-fullscreen" role="dialog" aria-modal="true" aria-label="Fullscreen visualizer">
    <div class="viz-head">
      <span class="t">crypt_of_fallen_kings.bax</span>
      <span class="pos" aria-label="Position">012:03 · bar 12 beat 3</span>
      <span class="spacer"></span>
      <span class="btn small lit" style="position:relative">\${co(2, 'left:-12px;top:-12px')}Visualizer</span>
      <button type="button" class="btn small">✕ Close (Esc)</button>
    </div>
    <div class="viz-body">
      \${channels.map((c) => \`<div class="viz-row ch\${c.id}"><span class="lab"><span class="chnum">\${c.id}</span>\${c.name}</span><span class="viz-trace"><svg viewBox="0 0 600 52" preserveAspectRatio="none"><path d="\${traces[c.id]}"/></svg></span></div>\`).join('')}
      <span class="viz-playhead" style="left:54%"></span>
    </div>
    <div class="viz-foot">
      <span>\${co(1, 'position:static;display:inline-grid;margin-right:2px')}Opened from the Visualizer button in the app bar (mockup 01) — also View › Fullscreen Visualizer</span>
      <span>Waveform rendering per channel, channel colour from channel-meta.ts</span>
      <span class="spacer"></span>
      <span>Esc or ✕ exits · identical in Visual and Code mode</span>
    </div>
  </div>
</div>
\${BB.caption('14 Fullscreen visualizer · ' + width + ' × ' + height, [
  'Visualizer button in the app bar opens the fullscreen overlay over the workspace',
  'Per-channel waveform traces in channel colours; playhead shows song position',
  'Playback continues; Esc / ✕ / close button returns focus to the workspace',
  'Same visualizer in Visual and Code mode (View › Song Visualizer toggles the docked pane)',
])}\`;

// highlight the Visualizer button in the app bar that opens this overlay
const vb = Array.from(document.querySelectorAll('.topbar .btn.small')).find((b) => b.textContent === 'Visualizer');
if (vb) vb.classList.add('lit');
`,
};
