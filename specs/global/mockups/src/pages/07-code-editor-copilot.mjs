// Source for generated `07-code-editor-copilot.html` — Code mode:
// parser-shaped BeatBax source, an aligned diagnostic and a proposed edit.
export default {
  slug: '07-code-editor-copilot',
  title: 'Desktop Mockup 07 - Code Mode: Editor + Copilot + Problems',
  widths: ['1024', '1280', '1920'],
  style: `
  .code-body { display: grid; grid-template-columns: 1fr 380px; min-height: 0; }
  .editor { background: var(--bb-color-surface-sunken); padding: 14px 0; font: 13px/1.55 var(--font); overflow: hidden; }
  .editor .ln { display: flex; }
  .editor .no { width: 52px; text-align: right; padding-right: 16px; color: var(--muted); user-select: none; }
  .editor .code-line { white-space: pre; color: var(--text); }
  .editor .code-line.diagnostic { background: color-mix(in srgb, var(--bb-color-status-warning) 12%, transparent); }
  .k  { color: var(--bb-syntax-function); } .s { color: var(--bb-syntax-string); }
  .n  { color: var(--bb-syntax-number); } .c { color: var(--muted); font-style: italic; }
  .v  { color: var(--bb-syntax-variable); } .a { color: var(--bb-syntax-attribute); }
  .right-dock { border-left: 1px solid var(--edge); background: var(--panel); display: flex; flex-direction: column; min-height: 0; }
  .dock-tabs { display: flex; border-bottom: 1px solid var(--edge); }
  .dock-tabs > * { padding: 7px 12px; font-size: 11px; color: var(--muted); border-right: 1px solid var(--edge); }
  .dock-tabs > .on { color: var(--text); box-shadow: inset 0 -2px 0 var(--accent); background: var(--panel-2); }
  .chat { flex: 1; padding: 12px; display: flex; flex-direction: column; gap: 10px; overflow: auto; font-size: 12px; }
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
  .problems .warn { color: var(--bb-color-status-warning); }
  .problems .ln-no { color: var(--muted); }
  .diff { margin-top: 8px; padding: 8px; border-radius: 6px; background: var(--bb-color-surface-sunken); font: 11px/1.6 var(--font); }
  .diff .before { color: var(--bb-color-status-danger); }
  .diff .after { color: var(--bb-color-status-success); }
  .diff button { margin-top: 8px; }
  @media (max-width: 1099px) {
    .code-body { grid-template-columns: 1fr; grid-template-rows: 1fr auto; }
    .right-dock { border-left: 0; border-top: 1px solid var(--edge); max-height: 320px; }
  }
`,
  script: `
const width = Number(new URLSearchParams(location.search).get('w') || 1920);
const height = ({ 1024: 700, 1280: 900, 1920: 1080 })[width] || 1080;
const appH = width === 1920 ? 1000 : height - 84;
const renderCode = (fixed) => {
  const rows = [
    '<span class="k">chip</span> <span class="v">gameboy</span>',
    '<span class="k">bpm</span> <span class="n">140</span>',
    '',
    '<span class="k">inst</span> lead type=pulse1 duty=50 env={"level":12,"direction":"down","period":2,"format":"gb"}',
    '<span class="k">inst</span> drums type=noise env={"level":12,"direction":"down","period":2,"format":"gb"} uge_note=C-7',
    '',
    '<span class="k">pat</span> lead_a = C5 . E5 . G5 . C6 . E5 . G5 . E5 . C5 .',
    '<span class="k">pat</span> drums_alt = C6 . G6 . C6 . G6 . C6 . G6 . C6 . G6 .',
    '',
    '<span class="k">seq</span> lead_seq = lead_a lead_a',
    '<span class="k">seq</span> drums_seq = drums_alt' + (fixed ? '*2' : ''),
    '',
    '<span class="k">channel</span> 1 =&gt; inst lead seq lead_seq',
    '<span class="k">channel</span> 4 =&gt; inst drums seq drums_seq',
    '<span class="k">play</span> auto repeat',
  ];
  return rows.map((html, i) => \`<div class="ln"><span class="no">\${i + 1}</span><span class="code-line\${i === 10 && !fixed ? ' diagnostic' : ''}" data-code-line="\${i + 1}">\${html || ' '}</span></div>\`).join('');
};

document.getElementById('root').innerHTML = \`
<div class="frame" style="width:\${width}px">
  \${BB.topbar('', { code: true })}
  <div class="app" style="height:\${appH}px;grid-template-rows:1fr">
    <div class="code-body">
      <div style="display:grid;grid-template-rows:1fr auto;min-height:0">
        <div class="editor" aria-label="BeatBax source code">\${renderCode(false)}</div>
        <div class="bottom-pane">
          <div class="bottom-tabs"><span class="on">Problems (1)</span><span>Output</span><span>Terminal</span></div>
          <div class="problems"><div><span class="warn">warning</span> drums_seq ends at step 16; the other channel continues through step 32 <span class="ln-no">— line 11</span></div></div>
        </div>
      </div>
      <div class="right-dock">
        <div class="dock-tabs"><span>Channels</span><span>Help</span><span class="on">Copilot</span></div>
        <div class="chat">
          <div class="msg user"><div class="who">You</div>Why does channel 4 stop in the second half?</div>
          <div class="msg ai"><div class="who">BeatBax Copilot</div><code>drums_seq</code> contains one 16-step pattern. The lead sequence has 32 steps, so channel 4 has no pattern for the second half. Here is a proposed repetition:</div>
          <div class="diff" aria-label="Proposed source change">
            <div class="before">− seq drums_seq = drums_alt</div>
            <div class="after">+ seq drums_seq = drums_alt*2</div>
            <button type="button" class="control-button primary" id="apply-fix">Apply change</button>
            <span id="apply-status" role="status" aria-live="polite"></span>
          </div>
        </div>
        <div class="chat-input">Ask BeatBax Copilot… (Ctrl+I)</div>
      </div>
    </div>
  </div>
</div>
\${BB.caption('07 Code mode · ' + width, ['BeatBax source uses pat / seq / channel declarations', 'diagnostic points to the sequence line that ends early', 'proposed source diff is visible before Apply', 'bottom pane: Problems / Output / Terminal', 'transport strip stays in the app bar'])}
\`;
document.getElementById('apply-fix').addEventListener('click', (event) => {
  document.querySelector('[data-code-line="11"]').innerHTML = '<span class="k">seq</span> drums_seq = drums_alt*2';
  document.querySelector('[data-code-line="11"]').classList.remove('diagnostic');
  document.querySelector('.problems').textContent = 'No problems';
  document.querySelector('.bottom-tabs .on').textContent = 'Problems (0)';
  event.currentTarget.disabled = true;
  document.getElementById('apply-status').textContent = 'Applied in this mockup';
});
`,
};
