// Source for generated `08-settings.html` — Settings window (modal over Code mode).
export default {
  slug: '08-settings',
  title: 'Desktop Mockup 08 - Settings Window',
  widths: ['1024', '1280', '1920'],
  style: `
  .scrim { position: absolute; inset: 0; background: color-mix(in srgb, black 45%, transparent); display: grid; place-items: center; }
  .modal { width: 860px; max-width: 92vw; height: min(620px, calc(100vh - 94px)); background: var(--panel); border: 1px solid var(--edge); border-radius: 10px; box-shadow: 0 24px 60px var(--shadow); display: grid; grid-template-columns: 200px 1fr; overflow: hidden; }
  .modal-nav { border-right: 1px solid var(--edge); padding: 10px; display: flex; flex-direction: column; gap: 2px; background: var(--bg); }
  .modal-nav .ni { padding: 7px 10px; border-radius: 6px; color: var(--muted); font-size: 12px; }
  .modal-nav .ni.on { background: var(--bb-color-accent-subtle); color: var(--accent); }
  .modal-body { padding: 16px 20px; overflow: auto; display: flex; flex-direction: column; gap: 14px; }
  .modal-body h2 { margin: 0; font-size: 15px; color: var(--text); }
  .field { display: grid; gap: 4px; max-width: 420px; }
  .field label { font-size: 12px; color: var(--text); font-weight: 600; }
  .field .hint { font-size: 11px; color: var(--muted); }
  .input, .select { padding: 7px 10px; border: 1px solid var(--edge); border-radius: 6px; background: var(--bb-color-surface-input); color: var(--text); font: 12px var(--font); }
  .seg2 { display: inline-flex; border: 1px solid var(--edge); border-radius: 6px; overflow: hidden; width: max-content; }
  .seg2 > * { padding: 6px 12px; font-size: 12px; background: var(--panel-2); color: var(--muted); border-right: 1px solid var(--edge); }
  .seg2 > .on { background: var(--bb-color-accent-subtle); color: var(--accent); }
  .toggle-row { display: flex; align-items: center; gap: 10px; font-size: 12px; color: var(--text); }
  .toggle { width: 34px; height: 18px; border-radius: 9px; background: var(--panel-3); border: 1px solid var(--edge); position: relative; }
  .toggle.on { background: var(--accent); border-color: var(--accent); }
  .toggle::after { content: ""; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 50%; background: var(--text); }
  .toggle.on::after { left: 18px; }
  .modal-foot { margin-top: auto; display: flex; justify-content: flex-end; gap: 8px; border-top: 1px solid var(--edge); padding-top: 12px; }
  .btn2 { padding: 7px 14px; border-radius: 6px; border: 1px solid var(--edge); background: var(--panel-2); color: var(--text); font-size: 12px; }
  .btn2.pri { background: var(--bb-color-accent-strong); border-color: transparent; color: var(--bb-color-text-on-accent); }
`,
  script: `
const query = new URLSearchParams(location.search);
const width = Number(query.get('w') || 1920);
const height = ({ 1024: 700, 1280: 900, 1920: 1080 })[width] || 1080;
const selectedTheme = query.get('theme') === 'light' ? 'Light' : 'Dark';
document.getElementById('root').innerHTML = \`
<div class="frame" style="width:\${width}px;height:\${height}px">
  \${BB.topbar('')}
  <div class="app" style="height:\${height - 80}px;grid-row:2"><div style="background:var(--bg)"></div></div>
  <div class="scrim" style="position:fixed;inset:0;top:78px">
    <div class="modal" role="dialog" aria-label="Settings">
      <div class="modal-nav">
        <div class="ni on">General</div><div class="ni">Editor</div><div class="ni">Playback</div>
        <div class="ni">AI / Copilot</div><div class="ni">Features</div><div class="ni">Plugins</div><div class="ni">Advanced</div>
      </div>
      <div class="modal-body">
        <h2>General</h2>
        <div class="field"><label>Theme · current selection</label><div class="seg2"><span class="\${selectedTheme === 'System' ? 'on' : ''}">System</span><span class="\${selectedTheme === 'Dark' ? 'on' : ''}">Dark</span><span class="\${selectedTheme === 'Light' ? 'on' : ''}">Light</span></div><span class="hint">Follows the OS when set to System; switches at runtime.</span></div>
        <div class="field"><label>Editing mode on start</label><div class="seg2"><span class="on">Visual</span><span>Code</span><span>Ask</span></div></div>
        <div class="toggle-row"><span class="toggle on"></span>Auto-save after parse</div>
        <div class="toggle-row"><span class="toggle"></span>Reduce motion</div>
        <div class="field"><label>Default chip</label><div class="select">gameboy ▾</div></div>
        <div class="modal-foot"><span class="btn2">Reset to defaults</span><span class="btn2">Cancel</span><span class="btn2 pri">Save</span></div>
      </div>
    </div>
  </div>
</div>
\${BB.caption('08 Settings · ' + width + ' × ' + height, ['left nav: General/Editor/Playback/AI/Features/Plugins/Advanced', 'current theme selection matches the capture theme', 'token-driven form controls (seg, toggle, input)', 'footer: reset / cancel / save', 'modal over the dimmed workspace'])}
\`;
`,
};
