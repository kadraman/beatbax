// Source for generated `15-visual-overlays.html` — edit here, then run `node generate.mjs`.
// Visual mode panel routing (ux-standard §3.1a): Help and Copilot are docked right-pane
// tabs in Code mode (mockup 07) and dialog overlays over the workspace in Visual mode.

export default {
  slug: '15-visual-overlays',
  title: 'Desktop Mockup 15 - Visual Mode: Help and Copilot as Dialog Overlays',
  widths: ['1024', '1280', '1920'],
  variants: [{ suffix: 'copilot', query: { overlay: 'copilot' }, widths: ['1920'] }],
  style: `
  .ovl-demo .app { height: 100%; grid-template-rows: 84px 1fr auto; }
  .ovl-workspace { padding: 24px; color: var(--muted); overflow: hidden; }
  .ovl-workspace h1 { margin: 0 0 6px; color: var(--text); font-size: 20px; }
  .ovl-scrim { position: absolute; inset: 0; z-index: 50; display: grid; place-items: center; background: color-mix(in srgb, black 45%, transparent); }
  .ovl-dialog { width: min(92vw, 640px); max-height: calc(100% - 48px); overflow: auto; background: var(--panel); border: 1px solid var(--edge); border-radius: 10px; box-shadow: 0 24px 60px var(--shadow); display: flex; flex-direction: column; }
  .ovl-head { display: flex; align-items: center; gap: 10px; padding: 12px 16px; border-bottom: 1px solid var(--edge); background: var(--panel-2); }
  .ovl-head h2 { margin: 0; font-size: 14px; flex: 1; }
  .ovl-body { padding: 14px 16px; display: grid; gap: 12px; font-size: 12px; }
  .ovl-body h3 { margin: 0 0 6px; font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 1px; }
  .ovl-links { display: grid; gap: 6px; }
  .ovl-links a { color: var(--accent); text-decoration: none; }
  .ovl-links a:hover { text-decoration: underline; }
  .kbd-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 18px; }
  .kbd-grid span { display: flex; align-items: center; gap: 8px; color: var(--muted); }
  .chat { display: flex; flex-direction: column; gap: 10px; }
  .msg { border-radius: 8px; padding: 8px 10px; max-width: 92%; }
  .msg.user { align-self: flex-end; background: var(--panel-3); }
  .msg.ai { align-self: flex-start; background: var(--bb-color-accent-subtle); border: 1px solid var(--accent); }
  .msg .who { font-size: 10px; color: var(--muted); text-transform: uppercase; margin-bottom: 4px; }
  .diff { padding: 8px; border-radius: 6px; background: var(--bb-color-surface-sunken); font: 11px/1.6 var(--font-mono); }
  .diff .before { color: var(--bb-color-status-danger); }
  .diff .after { color: var(--bb-color-status-success); }
  .diff button { margin-top: 8px; }
  .chat-input { padding: 8px 10px; border: 1px solid var(--edge); border-radius: 8px; color: var(--muted); background: var(--bg); font-size: 12px; }
  .ovl-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 10px 16px; border-top: 1px solid var(--edge); background: var(--panel-2); }
  @media (max-width: 1099px) { .kbd-grid { grid-template-columns: 1fr; } }
`,
  script: `
const query = new URLSearchParams(location.search);
const width = Number(query.get('w') || 1920);
const height = ({ 1024: 700, 1280: 900, 1920: 1080 })[width] || 1080;
const overlay = query.get('overlay') || 'help';
const co = BB.co;

const helpDialog = \`
  <div class="ovl-dialog" role="dialog" aria-modal="true" aria-labelledby="help-title">
    <div class="ovl-head"><h2 id="help-title">Help</h2><button type="button" class="btn small">✕ Close (Esc)</button></div>
    <div class="ovl-body">
      <div>
        <h3>Documentation</h3>
        <div class="ovl-links">
          <a href="#">BeatBax Docs — grammar, chips, exports</a>
          <a href="#">BeatBax Tutorial — first song in 10 minutes</a>
          <a href="#">Keyboard Shortcuts…</a>
          <a href="#">About BeatBax</a>
        </div>
      </div>
      <div>
        <h3>Shortcuts (subset)</h3>
        <div class="kbd-grid">
          <span><span class="kbd">Ctrl</span>+<span class="kbd">S</span> save</span>
          <span><span class="kbd">F1</span> command palette</span>
          <span><span class="kbd">Shift</span>+<span class="kbd">F10</span> context menu</span>
          <span><span class="kbd">Ctrl</span>+<span class="kbd">D</span> duplicate block</span>
          <span><span class="kbd">Alt</span>+<span class="kbd">←</span>/<span class="kbd">→</span> move block</span>
          <span><span class="kbd">Esc</span> close overlay</span>
        </div>
      </div>
    </div>
    <div class="ovl-foot"><span class="btn small pri">Open Docs</span><button type="button" class="btn small">Close</button></div>
  </div>\`;

const copilotDialog = \`
  <div class="ovl-dialog" role="dialog" aria-modal="true" aria-labelledby="copilot-title">
    <div class="ovl-head"><h2 id="copilot-title">BeatBax Copilot</h2><button type="button" class="btn small">✕ Close (Esc)</button></div>
    <div class="ovl-body">
      <div class="chat">
        <div class="msg user"><div class="who">You</div>Why does channel 4 stop in the second half?</div>
        <div class="msg ai"><div class="who">BeatBax Copilot</div><code>drums_seq</code> contains one 16-step pattern; the lead sequence has 32 steps. Proposed repetition:</div>
        <div class="diff" aria-label="Proposed source change">
          <div class="before">− seq drums_seq = drums_alt</div>
          <div class="after">+ seq drums_seq = drums_alt*2</div>
          <button type="button" class="btn small pri">Apply change</button>
        </div>
      </div>
      <div class="chat-input">Ask BeatBax Copilot… (Ctrl+I)</div>
    </div>
    <div class="ovl-foot"><button type="button" class="btn small">Close</button></div>
  </div>\`;

document.getElementById('root').innerHTML = \`
<div class="frame desktop-demo ovl-demo" style="width:\${width}px;height:\${height}px">
  <div class="app">
    \${BB.topbar('Sequence')}
    <main class="ovl-workspace">
      <h1>Sequence</h1>
      <p>Chorus › mel › lead_hook — workspace stays interactive behind the scrim only visually; the dialog traps focus.</p>
    </main>
    <footer class="mock-status" role="status">Ready · 140 BPM · Game Boy<span>Help / Copilot open as overlays in Visual mode</span></footer>
  </div>
  <div class="ovl-scrim">
    \${overlay === 'copilot' ? copilotDialog : helpDialog}
  </div>
</div>
\${BB.caption('15 Visual-mode overlays · ' + (overlay === 'copilot' ? 'Copilot' : 'Help') + ' · ' + width + ' × ' + height, [
  'Panel routing: docked right-pane tabs in Code mode (mockup 07), dialog overlays in Visual mode',
  'Same Help / Copilot components rehosted — never duplicated (FR-016)',
  overlay === 'copilot' ? 'Copilot overlay: chat, proposed diff, Apply change; one undoable source edit per apply' : 'Help overlay: docs links + shortcut reference; Esc / ✕ closes and restores focus',
  'Scrim dims the workspace; dialog is modal with focus trap and restore',
])}\`;
`,
};
