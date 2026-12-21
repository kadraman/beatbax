// Source for generated `18-toolbar-row.html` — edit here, then run `node generate.mjs`.
// Desktop toolbar row (features/toolbar/DesktopToolbar.tsx): file actions, undo/redo
// (spec 136 disabled-on-empty), code-editor Wrap/Fold, chip-filtered exporter group,
// Verify/Instruments, live status area, and the right-aligned view group. Density
// cascade mirrors TOOLBAR_DENSITIES on data-density: full → compact (labels drop,
// exporter labels stay) → tight (Export folds into a menu) → minimal.
// View → Toolbar (Ctrl/Cmd+Shift+B) hides the row entirely.

export default {
  slug: '18-toolbar-row',
  title: 'Desktop Mockup 18 - Toolbar Row (density cascade and states)',
  widths: ['1024', '1280', '1920'],
  variants: [
    { suffix: 'undo-empty', query: { undo: 'empty' }, widths: ['1920'] },
    { suffix: 'visual-mode', query: { view: 'visual' }, widths: ['1920'] },
    { suffix: 'export-open', query: { export: 'open' }, widths: ['1024'] },
    { suffix: 'status', query: { status: 'exported' }, widths: ['1920'] },
  ],
  style: `
  .toolbar-demo .topbar .toolbar-row { position: relative; }
  .tb-btn { padding: 4px 8px; font-size: 12px; }
  .tb-btn .tb-ic { font-size: 12px; line-height: 1; }
  .tb-btn:disabled { background: var(--bb-color-surface-disabled); border-color: var(--bb-color-border-subtle); color: var(--bb-color-text-disabled); cursor: default; }
  .tb-btn.lit { background: var(--bb-color-accent-subtle); border-color: var(--accent); color: var(--accent); }
  .tb-sep { width: 1px; height: 20px; background: var(--edge); }
  .tb-export-label { color: var(--muted); font-size: 12px; }
  .tb-status { color: var(--muted); font-size: 12px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tb-status[data-type="success"] { color: var(--bb-color-status-success); }
  .tb-status[data-type="info"] { color: var(--bb-color-status-info); }
  .tb-status[data-type="error"] { color: var(--bb-color-status-danger); }
  .tb-right { margin-inline-start: auto; display: inline-flex; align-items: center; gap: 6px; min-width: 0; }
  .tb-export-menu { position: relative; display: none; }
  .toolbar-row[data-density="compact"] .tb-label { display: none; }
  .toolbar-row[data-density="compact"] .tb-btn--export .tb-label { display: inline; }
  .toolbar-row[data-density="tight"] .tb-label { display: none; }
  .toolbar-row[data-density="tight"] .tb-export-inline,
  .toolbar-row[data-density="tight"] .tb-export-label { display: none; }
  .toolbar-row[data-density="tight"] .tb-export-menu { display: inline-flex; }
  .tb-export-menu .menu { top: calc(100% + 4px); left: 0; }
  .toolbar-workspace { padding: 32px; color: var(--muted); }
  .toolbar-workspace h1 { margin: 0 0 8px; color: var(--text); font-size: 20px; }
  .toolbar-workspace p { max-width: 660px; line-height: 1.6; }
`,
  script: `
const query = new URLSearchParams(location.search);
const width = Number(query.get('w') || 1920);
const height = ({ 1024: 700, 1280: 900, 1920: 1080 })[width] || 1080;
const mode = query.get('view') === 'visual' ? 'visual' : 'code';
const undoEmpty = query.get('undo') === 'empty';
const exportOpen = query.get('export') === 'open';
const status = query.get('status') === 'exported'
  ? { message: 'Exported crypt_of_fallen_kings.wav', type: 'success' }
  : { message: '', type: '' };
const density = width <= 1024 ? 'tight' : width <= 1280 ? 'compact' : 'full';
const code = mode === 'code';

const btn = (glyph, label, opts = {}) => \`<button type="button" class="btn tb-btn\${opts.cls ? ' ' + opts.cls : ''}"\${opts.id ? ' id="' + opts.id + '"' : ''}\${opts.title ? ' title="' + opts.title + '"' : ''}\${opts.dis ? ' disabled' : ''}\${opts.pressed ? ' aria-pressed="' + opts.pressed + '"' : ''}>\${glyph ? '<span class="tb-ic">' + glyph + '</span>' : ''}\${label ? '<span class="tb-label">' + label + '</span>' : ''}</button>\`;
const sep = '<span class="tb-sep" aria-hidden="true"></span>';

const exporters = [
  { id: 'wav', glyph: '∿', title: 'Export as WAV (.wav)' },
  { id: 'vgm', glyph: '▤', title: 'Export as VGM (.vgm)' },
  { id: 'uge', glyph: '◈', title: 'Export as UGE (.uge)' },
  { id: 'midi', glyph: '♪', title: 'Export as MIDI (.mid)' },
  { id: 'json', glyph: '❏', title: 'Export as JSON (.json)' },
];

const toolbar = \`
  <span class="tb-group">
    \${btn('✚', 'New', { id: 'tb-new', title: 'New song (Ctrl+N)' })}
    \${btn('✓', 'Save', { id: 'tb-save', title: 'Save .bax file (Ctrl+S)' })}
    \${btn('▤', 'Open', { id: 'tb-open', title: 'Open .bax file (Ctrl+O)' })}
  </span>
  \${sep}
  <span class="tb-group">
    \${btn('↩', 'Undo', { id: 'tb-undo', dis: undoEmpty, title: undoEmpty ? 'Nothing to undo' : 'Undo (Ctrl+Z)' })}
    \${btn('↪', 'Redo', { id: 'tb-redo', dis: undoEmpty, title: undoEmpty ? 'Nothing to redo' : 'Redo (Ctrl+Shift+Z)' })}
    \${code ? btn('↺', 'Wrap', { id: 'tb-wrap', title: 'Toggle word wrap', pressed: 'false' }) : ''}
    \${code ? btn('⌄', 'Fold', { id: 'tb-fold-comments', title: 'Fold All Comments', pressed: 'false' }) : ''}
  </span>
  \${sep}
  <span class="tb-export-inline">
    <span class="tb-export-label tb-label">Export:</span>
    \${exporters.map((e) => btn(e.glyph, e.id.toUpperCase(), { cls: 'tb-btn--export', id: 'tb-export-' + e.id, title: e.title })).join('')}
  </span>
  <span class="tb-export-menu">
    \${btn('⤓', 'Export', { id: 'tb-export-menu', title: 'Export' })}
    \${exportOpen ? '<div class="menu" role="menu" aria-label="Export">' + exporters.map((e) => '<div class="mi"><span>' + e.glyph + ' ' + e.id.toUpperCase() + ' (.' + (e.id === 'midi' ? 'mid' : e.id) + ')</span></div>').join('') + '</div>' : ''}
  </span>
  \${sep}
  <span class="tb-group">
    \${btn('✔', 'Verify', { id: 'tb-verify', title: 'Validate the current song (Alt+V)' })}
    \${btn('☰', 'Instruments', { id: 'tb-inst-edit', title: 'Instrument Editor (Ctrl+Alt+I)' })}
  </span>
  <span class="tb-right">
    <span class="tb-status" id="tb-status" aria-live="polite" data-type="\${status.type}">\${status.message}</span>
    \${code ? '' : btn('▦', 'Banks', { id: 'tb-banks', title: 'Banks (Ctrl+Alt+B)' })}
    \${btn('⛶', 'Visualizer', { id: 'tb-fullscreen-viz', title: 'Fullscreen Visualizer (Shift+F11)', pressed: 'false' })}
    \${btn('◐', 'Light', { id: 'tb-theme', title: 'Switch to light theme' })}
    \${btn('⚙', 'Settings', { id: 'tb-settings', title: 'Settings (Ctrl+,)' })}
  </span>\`;

document.getElementById('root').innerHTML = \`
  <div class="frame desktop-demo">
    <div class="app" style="height:\${height}px">
      \${BB.topbar('Song', { fullTransport: true, code })}
      <main class="toolbar-workspace">
        <h1>Toolbar row</h1>
        <p>\${density === 'tight'
          ? 'Tight density: labels drop and the exporter group folds into the Export menu (opened here via ?export=open).'
          : density === 'compact'
            ? 'Compact density: button labels drop (exporter labels stay); every action stays reachable by icon.'
            : 'Full density: file actions, undo/redo, code-editor Wrap/Fold, the chip-filtered Export group, Verify, Instruments, status, and the view group.'}</p>
        <p>View → Toolbar (Ctrl/Cmd+Shift+B) hides the row. Undo and Redo disable with "Nothing to undo/redo" while their stack is empty (spec 136).</p>
      </main>
      <footer class="mock-status" role="status">Ready · 0:00 · 140 BPM · Game Boy<span>Toolbar is identical in Visual and Code except Wrap/Fold (code editor) and Banks (visual)</span></footer>
    </div>
  </div>
  \${BB.caption('18 Toolbar row · ' + width + ' px · density ' + density + (code ? ' · Code mode' : ' · Visual mode'), [
    'Groups: file (New/Save/Open) · edit (Undo/Redo + code-only Wrap/Fold) · Export (chip-filtered buttons) · Verify/Instruments · status · view (Banks in Visual, Visualizer, Theme, Settings)',
    'Density cascade on data-density: full → compact (labels drop) → tight (Export folds into a menu) → minimal (status and separators drop)',
    'Undo/Redo disabled with "Nothing to undo/redo" on an empty stack (spec 136); ?undo=empty example',
    'Status area is aria-live and mirrors export/verify results; ?status=exported example, ?view=visual shows Banks instead of Wrap/Fold',
  ])}\`;

const row = document.querySelector('.topbar .toolbar-row');
row.dataset.density = density;
row.innerHTML = toolbar;
for (const button of row.querySelectorAll('[aria-pressed]')) {
  button.addEventListener('click', () => {
    const pressed = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(pressed));
    button.classList.toggle('lit', pressed);
  });
}
const themeBtn = row.querySelector('#tb-theme');
themeBtn.addEventListener('click', () => {
  const light = document.documentElement.dataset.theme === 'light';
  document.documentElement.dataset.theme = light ? 'dark' : 'light';
  const label = themeBtn.querySelector('.tb-label');
  if (label) label.textContent = light ? 'Light' : 'Dark';
});
const exportMenu = row.querySelector('#tb-export-menu');
if (exportMenu && exportOpen) {
  exportMenu.closest('.tb-export-menu').querySelector('.menu')?.addEventListener('click', (event) => {
    if (event.target.closest('.mi')) event.currentTarget.remove();
  });
  exportMenu.addEventListener('click', () => {
    const menu = exportMenu.closest('.tb-export-menu').querySelector('.menu');
    if (menu) menu.remove();
    else exportMenu.closest('.tb-export-menu').insertAdjacentHTML('beforeend', '<div class="menu" role="menu" aria-label="Export">' + exporters.map((e) => '<div class="mi"><span>' + e.glyph + ' ' + e.id.toUpperCase() + '</span></div>').join('') + '</div>');
  });
}
`,
};
