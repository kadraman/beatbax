// Source for generated `07-code-editor-copilot.html` — Code mode: editor,
// BeatBax Copilot dock (right pane) and Problems/Output (bottom pane).
export default {
  slug: '07-code-editor-copilot',
  title: '122 mockup 07 — Code mode: editor + Copilot + Problems',
  widths: ['1920'],
  style: `
  .code-body { display: grid; grid-template-columns: 1fr 380px; min-height: 0; }
  .editor { background: var(--bb-color-surface-sunken); padding: 14px 0; font: 13px/1.55 var(--font); overflow: hidden; }
  .editor .ln { display: flex; }
  .editor .no { width: 52px; text-align: right; padding-right: 16px; color: var(--muted); user-select: none; }
  .editor .code-line { white-space: pre; color: var(--text); }
  .k  { color: var(--bb-syntax-function); } .s { color: var(--bb-syntax-string); }
  .n  { color: var(--bb-syntax-number); } .c { color: var(--muted); font-style: italic; }
  .v  { color: var(--bb-syntax-variable); } .a { color: var(--bb-syntax-attribute); }
  .right-dock { border-left: 1px solid var(--edge); background: var(--panel); display: flex; flex-direction: column; min-height: 0; }
  .dock-tabs { display: flex; border-bottom: 1px solid var(--edge); }
  .dock-tabs > * { padding: 7px 12px; font-size: 11px; color: var(--muted); border-right: 1px solid var(--edge); }
  .dock-tabs > .on { color: var(--text); box-shadow: inset 0 -2px 0 var(--accent); background: var(--panel-2); }
  .chat { flex: 1; padding: 12px; display: flex; flex-direction: column; gap: 10px; overflow: hidden; font-size: 12px; }
  .msg { border-radius: 8px; padding: 8px 10px; max-width: 92%; }
  .msg.user { align-self: flex-end; background: var(--panel-3); }
  .msg.ai { align-self: flex-start; background: var(--bb-color-accent-subtle); border: 1px solid var(--accent); }
  .msg .who { font-size: 10px; color: var(--muted); text-transform: uppercase; margin-bottom: 4px; }
  .chat-input { margin: 0 12px 12px; padding: 8px 10px; border: 1px solid var(--edge); border-radius: 8px; color: var(--muted); background: var(--bg); font-size: 12px; }
  .bottom-pane { border-top: 1px solid var(--edge); background: var(--panel); }
  .bottom-tabs { display: flex; border-bottom: 1px solid var(--edge); }
  .bottom-tabs > * { padding: 5px 12px; font-size: 11px; color: var(--muted); }
  .bottom-tabs > .on { color: var(--text); background: var(--panel-2); box-shadow: inset 0 -2px 0 var(--accent); }
  .problems { padding: 8px 14px; font: 12px/1.7 var(--font); }
  .problems .err { color: var(--bb-color-status-danger); }
  .problems .warn { color: var(--bb-color-status-warning); }
  .problems .ln-no { color: var(--muted); }
`,
  script: `
const code = [
  ['<span class="c">// crypt_of_fallen_kings.bax — Code mode</span>', ''],
  ['<span class="k">chip</span> <span class="v">gameboy</span>', ''],
  ['<span class="k">tempo</span> <span class="n">140</span>', ''],
  ['', ''],
  ['<span class="k">pat</span> <span class="s">"lead_a"</span> <span class="a">len=16</span>', ''],
  ['  <span class="v">C5</span> . . <span class="v">E5</span> . . <span class="v">G5</span> _ _ . <span class="v">C6</span> . <span class="v">G5</span> . <span class="v">E5</span> .', ''],
  ['<span class="k">pat</span> <span class="s">"bass_a"</span> <span class="a">len=32</span>', ''],
  ['  <span class="v">C3</span> . <span class="v">C3</span> . <span class="v">G2</span> . <span class="v">G2</span> . <span class="v">A2</span> . <span class="v">A2</span> . <span class="v">F2</span> . <span class="v">G2</span> .', ''],
  ['', ''],
  ['<span class="k">seq</span> <span class="s">"song"</span>', ''],
  ['  <span class="v">ch1</span>: <span class="s">"lead_a"</span> x4', ''],
  ['  <span class="v">ch3</span>: <span class="s">"bass_a"</span> x2', ''],
].map(([html], i) => '<div class="ln"><span class="no">' + (i + 1) + '</span><span class="code-line">' + (html || ' ') + '</span></div>').join('');

document.getElementById('root').innerHTML = \`
<div class="frame" style="width:1920px">
  \${BB.topbar('', { code: true })}
  <div class="app" style="height:1000px;grid-template-rows:1fr">
    <div class="code-body">
      <div style="display:grid;grid-template-rows:1fr auto;min-height:0">
        <div class="editor">\${code}</div>
        <div class="bottom-pane">
          <div class="bottom-tabs"><span class="on">Problems (1)</span><span>Output</span><span>Terminal</span></div>
          <div class="problems">
            <div><span class="err">error</span> pat "lead_b": unknown note <span class="ln-no">— line 9, col 14</span></div>
            <div><span class="warn">warning</span> seq "song": channel ch4 unused <span class="ln-no">— line 14</span></div>
          </div>
        </div>
      </div>
      <div class="right-dock">
        <div class="dock-tabs"><span>Channels</span><span>Help</span><span class="on">Copilot</span></div>
        <div class="chat">
          <div class="msg user"><div class="who">You</div>Why does ch4 never play in the second half?</div>
          <div class="msg ai"><div class="who">BeatBax Copilot</div>ch4's sequence entry is <b>"drums_alt" x1</b> but the pattern is 32 steps against a 16-step window — it plays once then rests. Use <b>x2</b> or shorten the pattern.</div>
          <div class="msg user"><div class="who">You</div>Apply that fix</div>
        </div>
        <div class="chat-input">Ask BeatBax Copilot…  (Ctrl+I)</div>
      </div>
    </div>
  </div>
</div>
\${BB.caption('07 Code mode · 1920', ['Monaco editor, BeatBax syntax', 'right dock tabs: Channels / Help / Copilot', 'Copilot chat with apply-able fix', 'bottom pane: Problems / Output / Terminal', 'transport strip stays in the app bar'])}
\`;
`,
};
