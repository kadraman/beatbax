// Source for generated `16-titlebar-menubar.html` — edit here, then run `node generate.mjs`.
// Shell chrome above the app bar: 32 px frameless title bar (drag region, window controls)
// hosting the in-app menu bar on Windows/Linux; one menu open per ?menu=file|edit|view|help.

export default {
  slug: '16-titlebar-menubar',
  title: 'Desktop Mockup 16 - Title Bar and Menu Bar (open menu states)',
  widths: ['1024', '1280', '1920'],
  variants: [
    { suffix: 'menu-file', query: { menu: 'file' }, widths: ['1920'] },
    { suffix: 'menu-edit', query: { menu: 'edit' }, widths: ['1920'] },
    { suffix: 'menu-help', query: { menu: 'help' }, widths: ['1920'] },
  ],
  style: `
  .shell-demo { display: flex; flex-direction: column; }
  .titlebar { height: 32px; flex: 0 0 32px; display: flex; align-items: center; gap: 4px; padding: 0 10px; background: var(--panel); border-bottom: 1px solid var(--edge); -webkit-app-region: drag; user-select: none; }
  .tl { display: inline-flex; gap: 7px; margin-right: 8px; }
  .tl i { width: 11px; height: 11px; border-radius: 50%; background: var(--panel-3); border: 1px solid var(--edge); }
  .tl i:nth-child(1) { background: color-mix(in srgb, var(--bb-color-status-danger) 70%, transparent); }
  .tl i:nth-child(2) { background: color-mix(in srgb, var(--bb-color-status-warning) 70%, transparent); }
  .tl i:nth-child(3) { background: color-mix(in srgb, var(--bb-color-status-success) 70%, transparent); }
  .tb-title { color: var(--muted); font-size: 11px; margin-inline-start: 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .win-controls { margin-inline-start: auto; display: inline-flex; gap: 2px; -webkit-app-region: no-drag; }
  .win-controls span { width: 30px; height: 22px; display: grid; place-items: center; color: var(--muted); font-size: 11px; }
  .win-controls span:hover { background: var(--panel-3); color: var(--text); }
  .win-controls .close:hover { background: var(--bb-color-status-danger); color: var(--ink-on-accent); }
  .menubar { flex: 0 0 26px; display: flex; align-items: stretch; padding: 0 6px; background: var(--panel-2); border-bottom: 1px solid var(--edge); -webkit-app-region: no-drag; }
  .mb-item { position: relative; display: flex; align-items: center; }
  .mb-item > button { appearance: none; border: 0; background: transparent; color: var(--text); font: inherit; font-size: 12px; padding: 0 10px; height: 100%; cursor: default; border-radius: 4px; }
  .mb-item > button.on { background: var(--bb-color-accent-subtle); color: var(--accent); }
  .mb-item .menu { top: calc(100% + 2px); left: 0; min-width: 250px; }
  .menu .ck { inline-size: 16px; color: var(--accent); }
  .menu .mi .sub { color: var(--muted); }
  .shell-workspace { flex: 1; padding: 24px; color: var(--muted); overflow: hidden; min-height: 0; }
  .shell-workspace h1 { margin: 0 0 6px; color: var(--text); font-size: 20px; }
  .shell-demo .app { flex: 0 0 auto; height: auto; grid-template-rows: auto 1fr; }
`,
  script: `
const query = new URLSearchParams(location.search);
const width = Number(query.get('w') || 1920);
const height = ({ 1024: 700, 1280: 900, 1920: 1080 })[width] || 1080;
const menu = query.get('menu') || 'view';
const co = BB.co;

const mi = (label, k, opts = {}) => \`<div class="mi\${opts.hi ? ' hi' : ''}\${opts.dis ? ' dis' : ''}"><span>\${opts.ck ? '<span class="ck">✓</span> ' : ''}\${label}\${opts.sub ? ' <span class="sub">▸</span>' : ''}</span>\${k ? \`<span class="k">\${k}</span>\` : '<span class="k"></span>'}</div>\`;
const sep = '<div class="sep"></div>';

const menus = {
  file: \`<div class="menu" role="menu" aria-label="File">
    \${mi('New', 'Ctrl+N')}\${mi('Open…', 'Ctrl+O')}\${mi('Open Recent', '', { sub: true })}\${mi('Import', '', { sub: true })}
    \${sep}
    \${mi('Save', 'Ctrl+S')}\${mi('Save As…', 'Ctrl+Shift+S')}\${mi('Auto Save', '', { ck: true })}
    \${sep}
    \${mi('Export', '', { sub: true })}\${mi('Examples', '', { sub: true })}
    \${sep}
    \${mi('Exit', 'Alt+F4')}
  </div>\`,
  edit: \`<div class="menu" role="menu" aria-label="Edit">
    \${mi('Undo', 'Ctrl+Z')}\${mi('Redo', 'Ctrl+Shift+Z')}
    \${sep}
    \${mi('Cut', 'Ctrl+X')}\${mi('Copy', 'Ctrl+C')}\${mi('Paste', 'Ctrl+V')}\${mi('Select All', 'Ctrl+A')}
    \${sep}
    \${mi('Find', 'Ctrl+F')}\${mi('Replace', 'Ctrl+Alt+F')}
  </div>\`,
  view: \`<div class="menu" role="menu" aria-label="View">
    \${mi('Command Palette…', 'F1')}
    \${mi('Instrument Editor', '')}
    \${mi('Visual Mode', '', { ck: true })}\${mi('Code Mode', '')}
    \${sep}
    \${mi('Output', '', { ck: true })}\${mi('Problems', '', { ck: true })}\${mi('Toolbar', '', { ck: true })}\${mi('Transport Bar', '', { ck: true })}\${mi('Channel Mixer', '', { ck: true })}\${mi('Song Visualizer', '')}
    \${mi('Fullscreen Visualizer', 'Shift+F11')}
    \${sep}
    \${mi('AI Assistant', '')}
    \${sep}
    \${mi('Wrap Text', '')}\${mi('Fold All', '')}
    \${sep}
    \${mi('Zoom In', 'Cmd+=')}\${mi('Zoom Out', 'Cmd+-')}\${mi('Reset Zoom', 'Cmd+0')}
    \${sep}
    \${mi('Theme (Dark / Light)', '')}
    \${sep}
    \${mi('Settings…', 'Ctrl+,')}
    \${sep}
    \${mi('Reload', '')}
  </div>\`,
  help: \`<div class="menu" role="menu" aria-label="Help">
    \${mi('BeatBax Docs', '')}\${mi('BeatBax Tutorial', '')}\${mi('Keyboard Shortcuts…', '')}
    \${sep}
    \${mi('About BeatBax', '')}
  </div>\`,
};

const items = ['file', 'edit', 'view', 'help'];

document.getElementById('root').innerHTML = \`
<div class="frame desktop-demo shell-demo" style="width:\${width}px;height:\${height}px">
  <div class="titlebar">
    <span class="tl" aria-hidden="true"><i></i><i></i><i></i></span>
    <nav class="menubar" aria-label="Application menu">
      \${items.map((m) => \`<span class="mb-item">\${m === menu ? '<button type="button" class="on" aria-haspopup="menu" aria-expanded="true">' + m.charAt(0).toUpperCase() + m.slice(1) + '</button>' + menus[m] : '<button type="button" aria-haspopup="menu" aria-expanded="false">' + m.charAt(0).toUpperCase() + m.slice(1) + '</button>'}</span>\`).join('')}
    </nav>
    <span class="tb-title">crypt_of_fallen_kings.bax — BeatBax</span>
    <span class="win-controls" aria-hidden="true"><span>─</span><span>▢</span><span class="close">✕</span></span>
  </div>
  \${BB.topbar('Song', { fullTransport: true })}
  <main class="shell-workspace">
    <h1>Song</h1>
    <p>The shell stacks: 32 px title bar (drag region) → app bar (mockups 01/13) → workspace → status bar.</p>
  </main>
  <footer class="mock-status" role="status">Ready · 140 BPM · Game Boy<span>menu checkmarks mirror panel visibility</span></footer>
</div>
\${BB.caption('16 Title bar + menu bar · ' + width + ' × ' + height + ' · ' + menu + ' menu open', [
  '32 px frameless title bar is the drag region; traffic lights shown, window controls right (Win/Linux layout)',
  'In-app menu bar hosts File/Edit/View/Help on Windows/Linux; macOS keeps hiddenInset + minimal native app menu',
  'Open menu: ' + menu.toUpperCase() + ' — checkmarks (✓) sync to panel visibility state; accelerators from the shared map',
  'View › Theme switches data-theme without reload (ThemeProvider); View › Settings… opens mockup 08',
  'View › Fullscreen Visualizer opens mockup 14; Help/Copilot overlays in Visual mode are mockup 15',
])}\`;
`,
};
