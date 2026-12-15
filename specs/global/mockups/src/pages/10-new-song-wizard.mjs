// Source for generated `10-new-song-wizard.html` — New Song wizard (File > New).
// Redesigned to match the actual wizard: chip carousel (prev/next + card with
// image, preview, metadata, status, channel list, tips) + two-column form
// (song name / artist / BPM / tags | description + starter-kit toggles) + footer.
export default {
  slug: '10-new-song-wizard',
  title: 'Desktop Mockup 10 - New Song Wizard',
  widths: ['1024', '1280', '1920'],
  style: `
  .scrim { position: fixed; inset: 0; top: 84px; background: color-mix(in srgb, black 45%, transparent); display: grid; place-items: center; }
  .wiz { width: 860px; max-width: 94vw; max-height: calc(100vh - 100px); background: var(--panel); border: 1px solid var(--edge); border-radius: 10px; box-shadow: 0 24px 60px var(--shadow); overflow: hidden; display: flex; flex-direction: column; }
  .wiz-head { display: flex; align-items: center; padding: 12px 18px; border-bottom: 1px solid var(--edge); }
  .wiz-head h2 { margin: 0; font-size: 15px; color: var(--text); }
  .wiz-head .x { margin-left: auto; color: var(--muted); font-size: 14px; padding: 4px 8px; }
  .wiz-body { padding: 16px 18px; display: grid; gap: 16px; min-height: 0; overflow-y: auto; }
  .carousel { display: grid; grid-template-columns: 32px 1fr 32px; gap: 8px; align-items: center; }
  .car-btn { height: 32px; border: 1px solid var(--edge); border-radius: 6px; background: var(--panel-2); color: var(--muted); font-size: 12px; }
  .chip-card { display: grid; grid-template-columns: 180px 1fr; gap: 14px; background: var(--panel-2); border: 1px solid var(--accent); border-radius: 8px; padding: 12px; box-shadow: 0 0 0 1px var(--accent); }
  .chip-visual { position: relative; border-radius: 6px; background: var(--bb-color-surface-sunken); border: 1px solid var(--edge); min-height: 110px; display: grid; place-items: center; overflow: hidden; }
  .chip-visual .ph { width: 100%; height: 110px; background: linear-gradient(135deg, var(--ch1) 0%, var(--ch3) 100%); opacity: .25; }
  .chip-visual .play { position: absolute; bottom: 6px; right: 6px; }
  .chip-info { display: grid; gap: 6px; align-content: start; }
  .chip-info .nm { font-weight: 700; font-size: 14px; color: var(--text); display: flex; align-items: center; gap: 8px; }
  .chip-info .meta { color: var(--muted); font-size: 11px; }
  .chip-info .chans { display: flex; gap: 4px; flex-wrap: wrap; }
  .chip-info .tips { color: var(--muted); font-size: 11px; margin: 0; padding-left: 14px; }
  .dots { display: flex; gap: 5px; justify-content: center; }
  .dots i { width: 6px; height: 6px; border-radius: 50%; background: var(--panel-3); }
  .dots i.on { background: var(--accent); }
  .hint { text-align: center; color: var(--dim); font-size: 10px; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .col { display: grid; gap: 10px; align-content: start; }
  .fld { display: grid; gap: 4px; }
  .fld .l { font-size: 11px; color: var(--muted); }
  .fld .in { padding: 7px 9px; border: 1px solid var(--edge); border-radius: 6px; background: var(--bg); color: var(--text); font-size: 12px; font-family: var(--font); }
  .fld .in::placeholder { color: var(--dim); }
  .fld textarea.in { resize: vertical; min-height: 52px; }
  .fld .in.sm { max-width: 100px; }
  .toggles { display: grid; gap: 6px; background: var(--panel-2); border: 1px solid var(--edge); border-radius: 8px; padding: 10px 12px; }
  .toggles .h { font-size: 10px; color: var(--muted); text-transform: uppercase; letter-spacing: 1px; margin-bottom: 2px; }
  .tgl { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--text); }
  .tgl .box { width: 14px; height: 14px; border-radius: 4px; border: 1px solid var(--edge); background: var(--bg); display: grid; place-items: center; color: var(--ink-on-accent); font-size: 10px; }
  .tgl.on .box { background: var(--accent); border-color: var(--accent); }
  .wiz-foot { display: flex; justify-content: flex-end; gap: 8px; border-top: 1px solid var(--edge); padding: 12px 18px; }
  .btn2 { padding: 7px 14px; border-radius: 6px; border: 1px solid var(--edge); background: var(--panel-2); color: var(--text); font-size: 12px; }
  .btn2.pri { background: var(--bb-color-accent-strong); border-color: transparent; color: var(--bb-color-text-on-accent); }
`,
  script: `
const width = Number(new URLSearchParams(location.search).get('w') || 1920);
const height = ({ 1024: 700, 1280: 900, 1920: 1080 })[width] || 1080;
document.getElementById('root').innerHTML = \`
<div class="frame" style="width:\${width}px;height:\${height}px">
  <div class="app" style="height:\${height - 80}px">\${BB.topbar('')}<div style="background:var(--bg)"></div></div>
  <div class="scrim">
    <div class="wiz" role="dialog" aria-label="New Song Wizard">
      <div class="wiz-head"><h2>New Song Wizard</h2><span class="x">✕</span></div>
      <div class="wiz-body">
        <div>
          <div class="carousel">
            <span class="car-btn">◀</span>
            <div class="chip-card">
              <div class="chip-visual"><div class="ph"></div><span class="btn small play">▶ Preview</span></div>
              <div class="chip-info">
                <div class="nm">Game Boy (DMG-01) <span class="tag gen">Stable</span></div>
                <div class="meta">Nintendo Game Boy · 1989 · 2 pulse, 1 wave, 1 noise</div>
                <div class="chans">
                  <span class="tag ch1">1 Pulse1 · lead + sweep</span>
                  <span class="tag ch2">2 Pulse2 · harmony</span>
                  <span class="tag ch3">3 Wave · custom bass</span>
                  <span class="tag ch4">4 Noise · drums & FX</span>
                </div>
                <ul class="tips"><li>Draw a 32-sample waveform for custom bass sounds</li><li>Sweep on ch1 for classic landing-slide effects</li></ul>
              </div>
            </div>
            <span class="car-btn">▶</span>
          </div>
          <div class="dots" style="margin-top:8px"><i class="on"></i><i></i><i></i><i></i></div>
          <div class="hint">← → to switch chips</div>
        </div>
        <div class="cols">
          <div class="col">
            <div class="fld"><span class="l">Song name</span><span class="in" style="color:var(--dim)">Untitled song</span></div>
            <div class="fld"><span class="l">Artist</span><span class="in" style="color:var(--dim)">Your name</span></div>
            <div class="fld"><span class="l">BPM</span><span class="in sm">128</span></div>
            <div class="fld"><span class="l">Tags (optional)</span><span class="in" style="color:var(--dim)">demo, upbeat</span></div>
          </div>
          <div class="col">
            <div class="fld"><span class="l">Description</span><textarea class="in" rows="3"></textarea></div>
            <div class="toggles">
              <div class="h">Starter kit</div>
              <div class="tgl on"><span class="box">✓</span>Create example instruments</div>
              <div class="tgl on"><span class="box">✓</span>Create named effects</div>
              <div class="tgl"><span class="box"></span>Create example structure</div>
            </div>
          </div>
        </div>
      </div>
      <div class="wiz-foot"><span class="btn2">Cancel</span><span class="btn2 pri">Create &amp; open</span></div>
    </div>
  </div>
</div>
\${BB.caption('10 New Song wizard · ' + width + ' × ' + height, [
  'chip carousel: prev/next, card with image + preview, name, platform·year·channels, status badge, channel tags, tips, pagination dots',
  'left column: song name, artist, BPM (60–300), tags — all become song metadata lines',
  'right column: description + starter-kit toggles (example instruments / effects / structure)',
  'footer: Cancel / Create & open',
])}
\`;
`,
};
