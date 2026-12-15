// Source for generated `04-context-menu-drag.html` — edit here, then run `node generate.mjs`.
export default {
  slug: "04-context-menu-drag",
  title: 'Desktop Mockup 04 - Context Menu and Drag States',
  widths: ['1024', '1280', '1920'],
  style: `  .sheet { width: 100%; max-width: 1920px; padding: 16px; display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  @media (max-width: 1440px) { .sheet { grid-template-columns: 1fr; } }
  .panel { position: relative; background: var(--panel); border: 1px solid var(--edge); border-radius: 10px; padding: 12px 14px 16px; min-height: 450px; }
  .panel h3 { margin: 0 0 10px; font-size: 13px; display: flex; gap: 10px; align-items: center; }
  .panel h3 small { color: var(--muted); font-weight: 400; }
  .lanes { position: relative; }
  .lane-body { --bar: 192px; }
`,
  script: `
const width = Number(new URLSearchParams(location.search).get('w') || 1920);
const P = BB.PAT, co = BB.co, px = 12;
const lane = (ch, n, name, blocks, cls = '', extra = '') => \`
  <div class="lane \${ch} \${cls}">\${BB.laneHead(ch, n, name)}
    <div class="lane-body \${cls.includes('refuse') ? 'refuse' : ''}">\${blocks.map((b) => BB.block(b, px)).join('')}\${extra}</div></div>\`;
const L1 = (sel = '') => [
  { name: 'lead_a', len: 16, start: 0, tokens: P.lead_a },
  { name: 'lead_a', len: 16, start: 16, tokens: P.lead_a, cls: 'linked ' + sel },
  { name: 'lead_b', len: 16, start: 32, tokens: P.lead_b },
];
const L3 = [{ name: 'bass_a', len: 32, start: 0, tokens: P.bass_a }, { name: 'bass_a', len: 32, start: 32, tokens: P.bass_a, cls: 'linked' }];

const menu = \`
  <div class="menu" style="left:\${120 + 32 * px + 10}px;top:58px">
    <div class="mi"><span>Edit pattern</span><span class="k">Enter</span></div>
    <div class="mi"><span>Go to code</span><span class="k">F12</span></div>
    <div class="sep"></div>
    <div class="mi"><span>Move left</span><span class="k">Alt+&larr;</span></div>
    <div class="mi"><span>Move right</span><span class="k">Alt+&rarr;</span></div>
    <div class="mi hi"><span>Duplicate (linked)</span><span class="k">Ctrl+D</span></div>
    <div class="mi"><span>Clone unique</span><span class="k">Ctrl+Shift+D</span></div>
    <div class="mi"><span>Insert pattern after…</span><span class="k">Ins</span></div>
    <div class="mi"><span>Replace with…</span><span class="k">&#9656;</span></div>
    <div class="mi"><span>Swap with next</span><span class="k"></span></div>
    <div class="sep"></div>
    <div class="mi"><span>Copy</span><span class="k">Ctrl+C</span></div>
    <div class="mi"><span>Paste after</span><span class="k">Ctrl+V</span></div>
    <div class="mi"><span>Group into sequence</span><span class="k"></span></div>
    <div class="sep"></div>
    <div class="mi" style="color:var(--bb-color-status-danger)"><span>Delete</span><span class="k">Del</span></div>
  </div>\`;

const pA = \`
  <div class="panel">
    <h3>\${co(1, 'position:static')} Right-click a block <small>actions live in the menu and keyboard, not on the block</small></h3>
    <div class="lanes">\${lane('ch1', 1, 'Pulse 1', L1('selected'))}\${lane('ch3', 3, 'Wave', L3)}</div>
    \${menu}
    <div style="position:absolute;left:14px;bottom:14px;color:var(--muted);max-width:380px">Shortcut letters are provisional; the full map is fixed in the mockup review (tasks T004). Keys reserved elsewhere (F4, F11, Ctrl/Cmd+Alt+1/2/I, Ctrl/Cmd+Shift+T/M) are never used.</div>
  </div>\`;

const pB = \`
  <div class="panel">
    <h3>\${co(2, 'position:static')} Drag from the Pattern Bank <small>drops between blocks insert; they never replace</small></h3>
    <div class="lanes">\${lane('ch1', 1, 'Pulse 1', L1(), '', \`<span class="insert-marker" style="left:\${32 * px - 3}px"></span>\`)}\${lane('ch3', 3, 'Wave', L3)}</div>
    <div class="block ghostdrag ch1" style="left:\${120 + 32 * px + 26}px;top:90px;height:44px;width:\${16 * px}px;position:absolute"><div class="bn">lead_c</div><div class="bl">16 st</div></div>
    <span class="cursor" style="left:\${120 + 32 * px + 60}px;top:112px"></span>
    <div class="tooltip" style="left:\${120 + 16 * px}px;top:170px">Insert <b>lead_c</b> before lead_b on Pulse 1 · one undo</div>
  </div>\`;

const pC = \`
  <div class="panel">
    <h3>\${co(3, 'position:static')} Copy drag <small>hold Ctrl (Windows / Linux) or Option (Mac): linked duplicate; Clone unique stays in the menu</small></h3>
    <div class="lanes">\${lane('ch1', 1, 'Pulse 1', [
      { name: 'lead_a', len: 16, start: 0, tokens: P.lead_a, cls: 'selected' },
      { name: 'lead_b', len: 16, start: 16, tokens: P.lead_b },
      { name: 'lead_b', len: 16, start: 32, tokens: P.lead_b, cls: 'linked' },
    ], '', \`<span class="insert-marker" style="left:\${48 * px - 3}px"></span>\`)}\${lane('ch3', 3, 'Wave', L3)}</div>
    <div class="block ghostdrag ch1 linked" style="left:\${120 + 48 * px + 20}px;top:90px;height:44px;width:\${16 * px}px;position:absolute"><div class="bn">lead_a</div><div class="bl">16 st · linked copy</div></div>
    <span class="cursor" style="left:\${120 + 48 * px + 50}px;top:112px"></span>
    <span class="copy-badge" style="left:\${120 + 48 * px + 66}px;top:126px">+</span>
    <div class="tooltip" style="left:14px;bottom:14px;top:auto">Moving never forks a shared pattern. Editing its notes follows 113: <b>Make unique</b> or <b>Edit all ×4</b>.</div>
  </div>\`;

const pD = \`
  <div class="panel">
    <h3>\${co(4, 'position:static')} Invalid target <small>read-only lanes refuse the drop and say why</small></h3>
    <div class="lanes">\${lane('ch1', 1, 'Pulse 1', L1())}
      \${lane('ch2', 2, 'Pulse 2 <span class="tag">cat()</span>', [
        { name: 'cat(verse_harm, chorus_harm)', len: 64, start: 0, tokens: P.harm_a, cls: 'ro' },
      ], 'readonly refuse')}</div>
    <div class="block ghostdrag ch1" style="left:\${120 + 20 * px}px;top:120px;height:44px;width:\${16 * px}px;position:absolute"><div class="bn">lead_c</div><div class="bl">16 st</div></div>
    <span class="cursor" style="left:\${120 + 20 * px + 40}px;top:140px"></span>
    <span class="copy-badge" style="left:\${120 + 20 * px + 56}px;top:156px;background:var(--danger);color:var(--ink-on-accent)">&times;</span>
    <div class="tooltip err" style="left:\${120 + 8 * px}px;top:200px">Can't drop here: Pulse 2 plays <b>cat(…)</b>, which is edited in code. <span class="btn small" style="margin-left:8px">Go to code</span></div>
  </div>\`;

const pE = \`
  <div class="panel" style="grid-column: 1 / -1; min-height: 200px">
    <h3>\${co(5, 'position:static')} Keyboard-only equivalent <small>every drag has a pointer-only and a keyboard path (FR-006)</small></h3>
    <div style="display:flex;gap:28px;color:var(--muted);flex-wrap:wrap">
      <span><span class="kbd">&larr;</span> <span class="kbd">&rarr;</span> select block</span>
      <span><span class="kbd">&uarr;</span> <span class="kbd">&darr;</span> select lane</span>
      <span><span class="kbd">Shift</span>+arrows extend selection</span>
      <span><span class="kbd">Ctrl</span>+click add to selection</span>
      <span><span class="kbd">Alt</span>+<span class="kbd">&larr;</span>/<span class="kbd">&rarr;</span> move block (provisional)</span>
      <span><span class="kbd">Ctrl</span>+<span class="kbd">D</span> duplicate (linked)</span>
      <span><span class="kbd">Ctrl</span>+<span class="kbd">C</span> / <span class="kbd">V</span> copy and paste after</span>
      <span><span class="kbd">Del</span> delete</span>
      <span><span class="kbd">Shift</span>+<span class="kbd">F10</span> context menu</span>
      <span>Bank drawer: <span class="kbd">Enter</span> on an entry inserts it after the selected block</span>
    </div>
  </div>\`;

document.getElementById('root').innerHTML = \`
<div class="frame" style="width:\${width}px"><div class="sheet">\${pA}\${pB}\${pC}\${pD}\${pE}</div></div>
\${BB.caption('04 Context menu and drag states · ' + width + ' wide', ['context menu replaces block buttons', 'bank drag: insertion marker', 'copy drag: linked duplicate', 'refused drop with reason and Go to code', 'keyboard path for every drag'])}\`;
`,
};
