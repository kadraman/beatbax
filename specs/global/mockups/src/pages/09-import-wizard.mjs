// Source for generated `09-import-wizard.html` — Import MIDI wizard (five steps:
// File & chip → Song shape → Timing → Confirm → Results).
// Mockup shows step 2 "Song shape" with the arrangement radio cards, matching
// the actual MidiImportDialog fields (arrangement cards with promise + example,
// section bars, title) plus the config banner carried from step 1.
export default {
  slug: '09-import-wizard',
  title: 'Desktop Mockup 09 - Import MIDI Wizard',
  widths: ['1024', '1280', '1920'],
  style: `
  .scrim { position: fixed; inset: 0; top: 84px; background: color-mix(in srgb, black 45%, transparent); display: grid; place-items: center; }
  .wiz { width: 920px; max-width: 94vw; max-height: calc(100vh - 100px); background: var(--panel); border: 1px solid var(--edge); border-radius: 10px; box-shadow: 0 24px 60px var(--shadow); overflow: hidden; display: flex; flex-direction: column; }
  .wiz-head { display: flex; align-items: center; padding: 12px 18px; border-bottom: 1px solid var(--edge); }
  .wiz-head h2 { margin: 0; font-size: 15px; color: var(--text); }
  .wiz-head .fn { margin-left: 10px; color: var(--muted); font-size: 11px; }
  .wiz-head .x { margin-left: auto; color: var(--muted); font-size: 14px; }
  .wiz-steps { display: flex; border-bottom: 1px solid var(--edge); background: var(--bg); }
  .wiz-steps > * { flex: 1; padding: 9px 6px; font-size: 11px; color: var(--muted); text-align: center; border-right: 1px solid var(--edge); display: grid; gap: 2px; justify-items: center; }
  .wiz-steps > *:last-child { border-right: 0; }
  .wiz-steps .n { width: 16px; height: 16px; border-radius: 50%; background: var(--panel-3); color: var(--muted); font-size: 10px; display: grid; place-items: center; }
  .wiz-steps > .on { color: var(--accent); box-shadow: inset 0 -2px 0 var(--accent); background: var(--panel-2); }
  .wiz-steps > .on .n { background: var(--accent); color: var(--ink-on-accent); }
  .wiz-steps > .done { color: var(--text); }
  .wiz-steps > .done .n { background: var(--bb-color-status-success); color: var(--ink-on-accent); }
  .wiz-body { padding: 16px 20px; display: flex; flex-direction: column; gap: 14px; min-height: 0; overflow-y: auto; }
  .cfg { display: flex; align-items: center; gap: 10px; background: var(--panel-2); border: 1px solid var(--edge); border-radius: 8px; padding: 8px 12px; font-size: 11px; color: var(--muted); }
  .cfg b { color: var(--text); }
  .cfg .spacer { flex: 1; }
  .fld { display: grid; gap: 5px; }
  .fld .l { font-size: 11px; color: var(--muted); display: flex; gap: 8px; align-items: center; }
  .req { font-size: 9px; color: var(--bb-color-status-danger); text-transform: uppercase; letter-spacing: .5px; }
  .cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .card { border: 1px solid var(--edge); border-radius: 8px; padding: 10px; background: var(--panel-2); display: grid; gap: 6px; align-content: start; cursor: pointer; }
  .card.sel { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); background: var(--bb-color-accent-subtle); }
  .card .t { font-weight: 700; color: var(--text); font-size: 12px; display: flex; align-items: center; gap: 6px; }
  .card .t .dot { width: 10px; height: 10px; border-radius: 50%; border: 1px solid var(--edge); }
  .card.sel .t .dot { background: var(--accent); border-color: var(--accent); }
  .card .p { color: var(--muted); font-size: 11px; line-height: 1.4; }
  .card code { font-size: 10px; color: var(--accent); background: var(--bb-color-surface-sunken); border-radius: 4px; padding: 4px 6px; display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .sel-in { padding: 7px 9px; border: 1px solid var(--edge); border-radius: 6px; background: var(--bg); color: var(--text); font-size: 12px; display: flex; justify-content: space-between; }
  .sel-in .v { color: var(--muted); }
  .wiz-foot { display: flex; align-items: center; border-top: 1px solid var(--edge); padding: 12px 20px; }
  .btn2 { padding: 7px 14px; border-radius: 6px; border: 1px solid var(--edge); background: var(--panel-2); color: var(--text); font-size: 12px; }
  .btn2.pri { background: var(--bb-color-accent-strong); border-color: transparent; color: var(--bb-color-text-on-accent); }
  .btn2:disabled { opacity: .45; }
  .gap { flex: 1; }
`,
  script: `
const width = Number(new URLSearchParams(location.search).get('w') || 1920);
const height = ({ 1024: 700, 1280: 900, 1920: 1080 })[width] || 1080;
document.getElementById('root').innerHTML = \`
<div class="frame" style="width:\${width}px;height:\${height}px">
  <div class="app" style="height:\${height - 80}px">\${BB.topbar('')}<div style="background:var(--bg)"></div></div>
  <div class="scrim">
    <div class="wiz" role="dialog" aria-label="Import MIDI">
      <div class="wiz-head"><h2>Import MIDI</h2><span class="fn">beethoven_piano.mid — 6 tracks · 4:12</span><span class="x">✕</span></div>
      <div class="wiz-steps">
        <span class="done"><span class="n">✓</span>File &amp; chip</span>
        <span class="on"><span class="n">2</span>Song shape</span>
        <span><span class="n">3</span>Timing</span>
        <span><span class="n">4</span>Confirm</span>
        <span><span class="n">5</span>Results</span>
      </div>
      <div class="wiz-body">
        <div class="cfg">
          <span>Config: <b>beethoven_piano.import.json</b> · found next to the MIDI file</span>
          <span class="spacer"></span>
          <span class="btn2" style="padding:4px 10px">Browse…</span>
          <span class="btn2" style="padding:4px 10px">Clear</span>
        </div>
        <div class="fld">
          <span class="l">Arrangement <span style="color:var(--dim);font-weight:400">— how to write the song text; patterns and bar slices stay the same in every option</span></span>
          <div class="cards">
            <div class="card"><span class="t"><span class="dot"></span>Classic sequences</span><span class="p">seq playlists per channel — the classic .bax layout, easiest to read for small songs.</span><code>seq lead = lead_a lead_b*2</code></div>
            <div class="card sel"><span class="t"><span class="dot"></span>Sections + form</span><span class="p">Named sections and form main — best for editing song structure in the Pattern Grid.</span><code>form main = bars_1_8, bars_9_16</code></div>
            <div class="card"><span class="t"><span class="dot"></span>Beginner Mode</span><span class="p">section … use sugar with one channel auto line. Only when the import packs a full chip profile.</span><code>channel auto form main inst=…</code></div>
          </div>
        </div>
        <div class="row2">
          <div class="fld"><span class="l">Section bars</span><span class="sel-in"><span>8 bars</span><span class="v">▾</span></span></div>
          <div class="fld"><span class="l">Title</span><span class="sel-in"><span style="color:var(--dim)">From MIDI or filename</span></span></div>
        </div>
      </div>
      <div class="wiz-foot">
        <span class="btn2">Cancel</span>
        <span class="gap"></span>
        <span class="btn2">← Back</span>
        <span class="btn2 pri" style="margin-left:8px">Next →</span>
      </div>
    </div>
  </div>
</div>
\${BB.caption('09 Import MIDI wizard · step 2 Song shape · ' + width + ' × ' + height, [
  'five-step header with done (✓) / current (accent) / todo states — actual labels: File & chip, Song shape, Timing, Confirm, Results',
  'config banner carried from step 1: companion .import.json auto-detected, Browse / Clear',
  'arrangement radio cards with promise + example code (Classic sequences / Sections + form / Beginner Mode)',
  'section bars + title fields; footer Cancel / Back / Next',
])}
\`;
`,
};
