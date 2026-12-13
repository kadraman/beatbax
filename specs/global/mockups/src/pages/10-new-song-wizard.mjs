// Source for generated `10-new-song-wizard.html` — New Song wizard (first run / File > New).
export default {
  slug: '10-new-song-wizard',
  title: '122 mockup 10 — New Song wizard',
  widths: ['1024', '1920'],
  style: `
  .scrim { position: fixed; inset: 0; top: 78px; background: color-mix(in srgb, black 45%, transparent); display: grid; place-items: center; }
  .wiz { width: 720px; max-width: 94vw; background: var(--panel); border: 1px solid var(--edge); border-radius: 10px; box-shadow: 0 24px 60px var(--shadow); overflow: hidden; }
  .wiz-body { padding: 20px 24px; display: flex; flex-direction: column; gap: 14px; }
  .wiz-body h2 { margin: 0; font-size: 16px; }
  .chips { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
  .chip-card { border: 1px solid var(--edge); border-radius: 8px; padding: 12px 8px; text-align: center; background: var(--panel-2); font-size: 12px; color: var(--text); }
  .chip-card.sel { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); background: var(--bb-color-accent-subtle); }
  .chip-card .sub { display: block; font-size: 10px; color: var(--muted); margin-top: 3px; }
  .templates { display: grid; gap: 6px; }
  .tpl { display: flex; justify-content: space-between; padding: 9px 12px; border: 1px solid var(--edge); border-radius: 6px; background: var(--panel-2); font-size: 12px; color: var(--text); }
  .tpl.sel { border-color: var(--accent); }
  .tpl .m { color: var(--muted); }
  .wiz-foot { display: flex; justify-content: flex-end; gap: 8px; border-top: 1px solid var(--edge); padding: 12px 24px; }
  .btn2 { padding: 7px 14px; border-radius: 6px; border: 1px solid var(--edge); background: var(--panel-2); color: var(--text); font-size: 12px; }
  .btn2.pri { background: var(--bb-color-accent-strong); border-color: transparent; color: var(--bb-color-text-on-accent); }
`,
  script: `
document.getElementById('root').innerHTML = \`
<div class="frame" style="width:1920px;height:1080px">
  \${BB.topbar('')}
  <div class="app" style="height:1000px;grid-row:2"><div style="background:var(--bg)"></div></div>
  <div class="scrim">
    <div class="wiz" role="dialog" aria-label="New Song Wizard">
      <div class="wiz-body">
        <h2>New song</h2>
        <div style="font-size:12px;color:var(--muted)">1 · Pick a chip</div>
        <div class="chips">
          <div class="chip-card sel">Game Boy<span class="sub">4 ch · DMG</span></div>
          <div class="chip-card">NES<span class="sub">5 ch</span></div>
          <div class="chip-card">SID<span class="sub">3 voice</span></div>
          <div class="chip-card">Genesis<span class="sub">10 ch</span></div>
        </div>
        <div style="font-size:12px;color:var(--muted)">2 · Start from</div>
        <div class="templates">
          <div class="tpl sel"><span>Empty song</span><span class="m">untitled.bax</span></div>
          <div class="tpl"><span>Demo: bass + lead + drums</span><span class="m">starter.bax</span></div>
          <div class="tpl"><span>Blank pattern bank</span><span class="m">8 patterns</span></div>
        </div>
      </div>
      <div class="wiz-foot"><span class="btn2">Cancel</span><span class="btn2 pri">Create song</span></div>
    </div>
  </div>
</div>
\${BB.caption('10 New Song wizard · 1920', ['chip picker with selected state', 'template list', 'create / cancel footer'])}
\`;
`,
};
