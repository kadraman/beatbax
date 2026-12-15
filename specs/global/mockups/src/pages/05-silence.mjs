// Source for generated `05-silence.html` — edit here, then run `node generate.mjs`.
export default {
  slug: "05-silence",
  title: 'Desktop Mockup 05 - Silence',
  widths: ['1024', '1280', '1920'],
  style: `  :root { --cell: 38px; }
  .sheet { width: 100%; max-width: 1920px; padding: 16px; display: grid; grid-template-columns: 1.4fr 300px 1fr; gap: 16px; align-items: start; }
  @media (max-width: 1600px) { .sheet { grid-template-columns: 1fr; } }
  .panel { position: relative; background: var(--panel); border: 1px solid var(--edge); border-radius: 10px; padding: 12px 14px 16px; }
  .panel h3 { margin: 0 0 10px; font-size: 13px; display: flex; gap: 10px; align-items: center; }
  .panel h3 small { color: var(--muted); font-weight: 400; }
  .lane-body { --bar: 128px; }
  .srow { grid-template-columns: 110px 1fr; }
  .note { color: var(--muted); font-size: 11px; margin-top: 10px; }
  .drawer { width: auto; border: 1px solid var(--edge); border-radius: 10px; padding-bottom: 8px; }
`,
  script: `
const width = Number(new URLSearchParams(location.search).get('w') || 1920);
const P = BB.PAT, co = BB.co, px = 8;
const lane = (ch, n, name, blocks) => \`<div class="lane \${ch}">\${BB.laneHead(ch, n, name)}<div class="lane-body">\${blocks.map((b) => BB.block(b, px)).join('')}</div></div>\`;

const grid = \`
  <div class="panel">
    <h3>\${co(1, 'position:static')} Pattern Grid <small>silence is dimmed and hatched, keeps its length, stays selectable</small></h3>
    \${lane('ch1', 1, 'Pulse 1', [{ name: 'lead_a', len: 16, start: 0, tokens: P.lead_a }, { name: 'lead_a', len: 16, start: 16, tokens: P.lead_a, cls: 'linked' }, { name: 'lead_b', len: 16, start: 32, tokens: P.lead_b }, { name: 'lead_a', len: 16, start: 48, tokens: P.lead_a, cls: 'linked' }])}
    \${lane('ch2', 2, 'Pulse 2', [{ name: 'rest16', len: 16, start: 0, silence: true }, { name: 'rest16', len: 16, start: 16, silence: true, cls: 'linked selected' }, { name: 'harm_a', len: 16, start: 32, tokens: P.harm_a }, { name: 'tie16', len: 16, start: 48, tokens: P.tie16 }])}
    \${lane('ch3', 3, 'Wave', [{ name: 'bass_a', len: 32, start: 0, tokens: P.bass_a }, { name: 'bass_a', len: 32, start: 32, tokens: P.bass_a, cls: 'linked' }])}
    \${lane('ch4', 4, 'Noise', [{ name: 'rest16', len: 16, start: 0, silence: true }, { name: 'drum_fill', len: 16, start: 16, tokens: P.drum_fill }, { name: 'drum_fill', len: 16, start: 32, tokens: P.drum_fill, cls: 'linked' }, { name: 'drum_fill', len: 16, start: 48, tokens: P.drum_fill, cls: 'linked' }])}
    <div class="note">\${co(2, 'position:static;display:inline-grid')} <b>tie16</b> on Pulse 2 holds sustains, so it continues harm_a's last note: it is music, drawn normally. Only patterns whose steps are all rests count as silence.</div>
  </div>\`;

const bank = \`
  <aside class="drawer">
    <div class="drawer-head"><div class="seg"><span class="on">Patterns</span><span>Sequences</span></div></div>
    <div class="bank-title"><span>\${co(3, 'position:static;display:inline-grid')} Banks</span></div>
    <div class="bank-item ch2"><div class="row"><span class="name">harm_a</span><span class="meta">16 st · ×1</span></div>\${BB.mini(P.harm_a)}</div>
    <div class="bank-item ch2"><div class="row"><span class="name">tie16</span><span class="meta">16 st · ×1</span></div>\${BB.mini(P.tie16)}</div>
    <div class="bank-item silence"><div class="row"><span class="name">rest16</span><span class="tag sil">silence</span><span class="meta">16 st · ×3</span></div>\${BB.mini(P.rest16)}</div>
    <div class="bank-item silence"><div class="row"><span class="name">rest8</span><span class="tag sil">silence</span><span class="tag unused">Unused</span><span class="meta">8 st · ×0</span></div>\${BB.mini(P.rest16.slice(0, 8), 8)}</div>
  </aside>\`;

const editor = \`
  <div class="panel">
    <h3>\${co(4, 'position:static')} Step editor <small>rest16 selected</small></h3>
    <div class="rows">
      <div class="srow ch2"><div class="lab"><span class="chnum">2</span>rest16</div><div class="cells">\${BB.cells(P.rest16, { silence: true })}</div></div>
      <div class="srow ch2"><div class="lab"><span class="chnum">2</span>tie16</div><div class="cells">\${BB.cells(P.tie16)}</div></div>
    </div>
    <div class="note">Silence uses a hatch and low contrast, not only colour, so it reads for colour-blind users. Click any cell of rest16 to start writing notes.</div>
  </div>\`;

document.getElementById('root').innerHTML = \`
<div class="frame" style="width:\${width}px"><div class="sheet">\${grid}\${bank}\${editor}</div></div>
\${BB.caption('05 Silence · ' + width + ' wide', ['all-rest blocks: dim + hatch + length, never hidden', 'sustain-only blocks stay normal', 'silence tag in the banks', 'silence in the step editor'])}\`;
`,
};
