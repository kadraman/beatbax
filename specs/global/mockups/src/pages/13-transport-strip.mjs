// Transport-strip target for Desktop feature 125. The shared topbar displays
// the persistent controls; this page adds the wide-only actions and position.
export default {
  slug: '13-transport-strip',
  title: 'Desktop Mockup 13 - Transport Strip',
  widths: ['1024', '1280', '1920'],
  style: `
  .transport-controls { display: flex; align-items: center; gap: 5px; min-width: 0; white-space: nowrap; }
  .transport-controls .btn { justify-content: center; padding: 4px 7px; }
  .transport-controls .transport-bpm { font-variant-numeric: tabular-nums; }
  .transport-position { color: var(--text); font: 12px var(--font-mono); padding: 4px 6px; border: 1px solid var(--edge); border-radius: 5px; background: var(--bg); }
  [data-fit-level="1"] .transport-position { display: none; }
  [data-fit-level="2"] .transport-position,
  [data-fit-level="2"] .transport-rewind,
  [data-fit-level="2"] .transport-apply { display: none; }
  [data-fit-level="3"] .transport-position,
  [data-fit-level="3"] .transport-rewind,
  [data-fit-level="3"] .transport-apply,
  [data-fit-level="3"] .transport-loop,
  [data-fit-level="3"] .transport-live,
  [data-fit-level="3"] .transport-record { display: none; }
  .transport-workspace { padding: 32px; color: var(--muted); }
  .transport-workspace h1 { margin: 0 0 8px; color: var(--text); font-size: 20px; }
  .transport-workspace p { max-width: 660px; line-height: 1.6; }
  @media (max-width: 1099px) {
    .desktop-demo .topbar .row { gap: 8px; flex-wrap: wrap; height: auto; min-height: 40px; }
    .transport-controls { flex: 1 1 auto; }
  }
`,
  script: `
const query = new URLSearchParams(location.search);
const width = Number(query.get('w') || 1920);
const height = ({ 1024: 700, 1280: 900, 1920: 1080 })[width] || 1080;
const fitLevel = window.innerWidth <= 900 ? 3 : window.innerWidth <= 1150 ? 2 : window.innerWidth <= 1440 ? 1 : 0;
const compactSummary = fitLevel >= 2
  ? 'Compact: position, Rewind, and Apply yield space; Play/Pause, Stop, Loop, BPM, and Live remain visible.'
  : fitLevel === 1
    ? 'Mid-width: hide the position readout first; all transport actions remain visible.'
    : 'Wide: all transport actions and the bar:beat position readout are visible.';
document.getElementById('root').innerHTML = \`
  <div class="frame desktop-demo">
    <div class="app" style="height:\${height}px">
      \${BB.topbar('Song', { fullTransport: true })}
      <main class="transport-workspace">
        <h1>Transport strip</h1>
        <p>\${compactSummary} BPM opens the tempo editor; playback time remains in the status bar.</p>
        <p>Rewind and Apply are secondary actions: they stay available at wide widths and give way before the persistent playback controls at 1024 px.</p>
      </main>
      <footer class="mock-status" role="status">Ready · 0:00 · 140 BPM · Game Boy<span>Transport is identical in Visual and Code</span></footer>
    </div>
  </div>
  \${BB.caption('13 Transport strip · ' + width + ' px · fit level ' + fitLevel, [
    'Persistent: Play/Pause, Stop, Loop, BPM, Live, Rec (Rec enabled in Code mode only)',
    'Wide-only: Rewind and Apply; bar:beat position is the first readout hidden',
    '1024 px: Rewind / Apply / position yield space; core playback controls remain visible',
  ])}
\`;
const controls = document.querySelector('[data-transport-fit]');
const updateFitLevel = () => {
  controls.dataset.fitLevel = window.innerWidth <= 900 ? '3' : window.innerWidth <= 1150 ? '2' : window.innerWidth <= 1440 ? '1' : '0';
};
window.addEventListener('resize', updateFitLevel);
for (const button of document.querySelectorAll('.transport-loop, .transport-live')) {
  button.addEventListener('click', () => {
    const pressed = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(pressed));
    if (button.classList.contains('transport-live')) button.textContent = pressed ? '⚡ Live on' : '⚡ Live off';
  });
}
const play = document.querySelector('.transport-play');
play.addEventListener('click', () => {
  const stopped = play.getAttribute('data-transport-state') !== 'playing';
  const next = stopped ? 'playing' : 'stopped';
  play.setAttribute('data-transport-state', next);
  play.setAttribute('aria-label', stopped ? 'Pause' : 'Play');
  play.title = stopped ? 'Pause' : 'Play';
  play.textContent = stopped ? '⏸' : '▶';
});
`,
};
