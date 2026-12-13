// Source for generated `09-import-wizard.html` — Import MIDI wizard (five steps).
export default {
  slug: '09-import-wizard',
  title: '122 mockup 09 — Import MIDI wizard',
  widths: ['1024', '1920'],
  style: `
  .scrim { position: fixed; inset: 0; top: 78px; background: color-mix(in srgb, black 45%, transparent); display: grid; place-items: center; }
  .wiz { width: 900px; max-width: 94vw; background: var(--panel); border: 1px solid var(--edge); border-radius: 10px; box-shadow: 0 24px 60px var(--shadow); overflow: hidden; display: flex; flex-direction: column; }
  .wiz-steps { display: flex; gap: 0; border-bottom: 1px solid var(--edge); background: var(--bg); }
  .wiz-steps > * { flex: 1; padding: 10px 8px; font-size: 11px; color: var(--muted); text-align: center; border-right: 1px solid var(--edge); }
  .wiz-steps > .on { color: var(--accent); box-shadow: inset 0 -2px 0 var(--accent); background: var(--panel-2); }
  .wiz-steps > .done { color: var(--text); }
  .wiz-body { padding: 18px 22px; display: flex; flex-direction: column; gap: 12px; min-height: 380px; }
  .wiz-body h2 { margin: 0; font-size: 15px; }
  .wiz-body p { margin: 0; font-size: 12px; color: var(--muted); }
  .cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .card { border: 1px solid var(--edge); border-radius: 8px; padding: 10px; background: var(--panel-2); font-size: 12px; display: grid; gap: 4px; }
  .card.sel { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
  .card .t { font-weight: 700; color: var(--text); }
  .card .m { color: var(--muted); font-size: 11px; }
  .card .chip-tag { justify-self: start; }
  .wiz-foot { display: flex; justify-content: space-between; border-top: 1px solid var(--edge); padding: 12px 22px; }
  .btn2 { padding: 7px 14px; border-radius: 6px; border: 1px solid var(--edge); background: var(--panel-2); color: var(--text); font-size: 12px; }
  .btn2.pri { background: var(--bb-color-accent-strong); border-color: transparent; color: var(--bb-color-text-on-accent); }
  .btn2:disabled { opacity: .45; }
`,
  script: `
document.getElementById('root').innerHTML = \`
<div class="frame" style="width:1920px;height:1080px">
  \${BB.topbar('')}
  <div class="app" style="height:1000px;grid-row:2"><div style="background:var(--bg)"></div></div>
  <div class="scrim">
    <div class="wiz" role="dialog" aria-label="Import MIDI">
      <div class="wiz-steps">
        <span class="done">1 · File</span><span class="done">2 · Chip</span><span class="on">3 · Tracks</span><span>4 · Confirm</span><span>5 · Results</span>
      </div>
      <div class="wiz-body">
        <h2>Assign tracks to channels</h2>
        <p>beethoven_piano.mid — 6 tracks detected. Pick an arrangement card per track, or leave as "skip".</p>
        <div class="cards">
          <div class="card sel"><span class="t">Track 1 · Piano RH</span><span class="m">412 notes · 4:12</span><span class="tag gen chip-tag">→ ch1 Pulse 1</span></div>
          <div class="card"><span class="t">Track 2 · Piano LH</span><span class="m">388 notes · 4:12</span><span class="tag">→ ch2 Pulse 2</span></div>
          <div class="card"><span class="t">Track 3 · Bass</span><span class="m">201 notes · 4:12</span><span class="tag">→ ch3 Wave</span></div>
          <div class="card"><span class="t">Track 4 · Drums</span><span class="m">96 hits · 4:12</span><span class="tag sil">skip</span></div>
          <div class="card"><span class="t">Track 5 · Strings</span><span class="m">655 notes · 4:12</span><span class="tag">→ ch4 Noise</span></div>
          <div class="card"><span class="t">Track 6 · Tempo map</span><span class="m">meta</span><span class="tag unused">auto</span></div>
        </div>
      </div>
      <div class="wiz-foot"><span class="btn2">← Back</span><span style="display:flex;gap:8px"><span class="btn2">Cancel</span><span class="btn2 pri">Next →</span></span></div>
    </div>
  </div>
</div>
\${BB.caption('09 Import MIDI wizard · 1920', ['five-step header with done/active states', 'arrangement cards per track with channel target', 'skip / auto tags', 'back / cancel / next footer'])}
\`;
`,
};
