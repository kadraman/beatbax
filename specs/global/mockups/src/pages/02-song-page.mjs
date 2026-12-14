// Source for generated `02-song-page.html` — edit here, then run `node generate.mjs`.
export default {
  slug: "02-song-page",
  title: "117 mockup 02 \u2014 Song page",
  widths: ["1920"],
  style: `  .song { padding: 14px 16px; display: grid; gap: 14px; align-content: start; position: relative; }
  .h { color: var(--muted); text-transform: uppercase; font-size: 10px; letter-spacing: 1px; margin-bottom: 6px; display: flex; gap: 8px; align-items: center; }
   .roles .lane { height: 50px; grid-template-columns: 152px 1fr; }
   .roles .channel-actions { margin-inline-start: auto; }
  .roles .lane-body { --bar: 176px; }
  .code { padding: 10px 12px; border-radius: 8px; background: var(--bb-color-surface-sunken); border: 1px solid var(--edge); color: var(--text); white-space: pre; font-size: 12px; }
  .code .add { background: var(--bb-color-status-success-subtle); color: var(--bb-color-status-success); }
  .code .k { color: var(--bb-syntax-function); }
  .sbtn-pos { position: relative; }
`,
  script: `
const P = BB.PAT, co = BB.co, stepPx = 11;
const seqItem = (name, items, uses, extra = '', tag = '') => \`
  <div class="bank-item \${extra}" style="--ch:var(--bb-color-status-info)">
    <div class="row"><span class="name">\${name}</span>\${tag}\${uses === 0 ? '<span class="tag unused">Unused</span>' : ''}<span class="meta">\${uses === null ? '' : '×' + uses}</span></div>
    <div style="color:var(--muted);font-size:10px">\${items}</div>
  </div>\`;

const drawer = \`
  <aside class="drawer">
    <div class="drawer-head">
      <div class="seg"><span>Patterns 9</span><span class="on">Sequences 6</span></div>
      <div class="search">&#128269; Search sequences…</div>
      <div style="display:flex;gap:6px"><span class="btn small">+ New</span><span class="btn small">Group into sequence</span></div>
    </div>
    <div class="bank-title"><span>Authored</span><span>sort: name</span></div>
    \${seqItem('verse_lead', 'lead_a lead_b', 2)}
    \${seqItem('chorus_lead', 'lead_b lead_a', 0, 'dragging')}
    \${seqItem('bass_line', 'bass_a*2', 3)}
    \${seqItem('drum_loop', 'drum_4*3 drum_fill', 2)}
    <div class="bank-title"><span>Generated from sections</span></div>
    \${seqItem('verse_mel', 'from section verse', null, 'readonly', '<span class="tag gen">generated</span>')}
    \${seqItem('chorus_mel', 'from section chorus', null, 'readonly', '<span class="tag gen">generated</span>')}
    \${seqItem('chorus_bass', 'from section chorus', null, 'readonly', '<span class="tag gen">generated</span>')}
  </aside>\`;

const roles = [
  { ch: 'ch1', n: 1, role: 'mel', items: [{ name: 'lead_b', len: 16, start: 0, tokens: P.lead_b }] },
  { ch: 'ch2', n: 2, role: 'harm', items: [{ name: 'harm_a', len: 16, start: 0, tokens: P.harm_a }, { name: 'harm_a', len: 16, start: 16, tokens: P.harm_a, cls: 'linked' }, { name: 'harm_a', len: 16, start: 32, tokens: P.harm_a, cls: 'linked' }] },
  { ch: 'ch3', n: 3, role: 'bass', seq: { name: 'bass_line', len: 64 } },
  { ch: 'ch4', n: 4, role: 'perc', seq: { name: 'drum_loop', len: 32 }, items2: [{ name: 'drum_fill', len: 16, start: 32, tokens: P.drum_fill }] },
];

const roleLanes = roles.map((r) => \`
  <div class="lane \${r.ch}">
    <div class="lane-head"><span class="chnum">\${r.n}</span><span class="nm">\${r.role}</span>
      \${BB.channelButtons({ id: r.n, name: ['Pulse 1', 'Pulse 2', 'Wave', 'Noise'][r.n - 1] }, true)}</div>
    <div class="lane-body" style="--bar:\${16 * stepPx}px">
      \${(r.items || []).map((b) => BB.block(b, stepPx)).join('')}
      \${r.seq ? \`<div class="item seqref" style="left:0;width:\${r.seq.len * stepPx - 4}px">\${r.seq.name} <span style="color:var(--muted)">· \${r.seq.len} st</span></div>\` : ''}
      \${(r.items2 || []).map((b) => BB.block(b, stepPx)).join('')}
      \${r.role === 'mel' ? \`<span class="insert-marker" style="left:\${16 * stepPx - 3}px"></span>
        <div class="item seqref block ghostdrag" style="position:absolute;left:\${16 * stepPx + 30}px;top:20px;bottom:auto;height:34px;width:\${32 * stepPx}px">chorus_lead <span style="color:var(--muted)">· 32 st</span></div>
        <span class="cursor" style="left:\${16 * stepPx + 60}px;top:36px"></span>\` : ''}
    </div>
  </div>\`).join('');

document.getElementById('root').innerHTML = \`
<div class="frame" style="width:1920px;height:1080px">
  <div class="app">
    \${BB.topbar('Song')}
    <div class="body">
      \${drawer}
      <div class="song">
        <div class="sbtn-pos">
          <div class="h">Sections \${co(1, 'position:static')}</div>
          <div class="sections">
            <div class="secbtn">Intro<small>16 st · ×1</small></div>
            <div class="secbtn">Verse<small>64 st · ×2</small></div>
            <div class="secbtn on">Chorus<small>64 st · ×3</small></div>
            <div class="secbtn">Bridge<small>32 st · ×1</small></div>
            <div class="secbtn add">+ New section</div>
          </div>
        </div>
        <div>
          <div class="h">Form main \${co(2, 'position:static')} <span style="text-transform:none;letter-spacing:0">drag to reorder · right-click for duplicate / remove</span></div>
          <div class="form">
            <span class="f">Intro</span><span class="f">Verse</span><span class="f on">Chorus</span><span class="f">Verse</span><span class="f on">Chorus</span><span class="f">Bridge</span><span class="f on">Chorus</span>
            <span class="f" style="border-style:dashed;color:var(--muted)">+</span>
          </div>
        </div>
        <div class="roles" style="position:relative">
          <div class="h">Section chorus · role lanes \${co(3, 'position:static')} <span style="text-transform:none;letter-spacing:0">patterns and sequences both drop here</span></div>
           <div class="ruler" style="margin-left:152px">\${Array.from({ length: 4 }, (_, i) => \`<span style="left:\${i * 16 * stepPx + 3}px">\${i + 1}</span>\`).join('')}</div>
          \${roleLanes}
           \${co(4, \`left:\${152 + 16 * stepPx - 6}px;top:46px\`)}
           <div class="tooltip" style="left:\${152 + 16 * stepPx + 400}px;top:60px">Insert <b>chorus_lead</b> after lead_b in role <b>mel</b> · one undo</div>
        </div>
        <div>
          <div class="h">Text after drop \${co(5, 'position:static')} <span style="text-transform:none;letter-spacing:0">read-only preview; the .bax text stays the song</span></div>
<div class="code"><span class="k">section</span> chorus {
  mel  = lead_b <span class="add">chorus_lead</span>
  harm = harm_a harm_a harm_a
  bass = bass_line
  perc = drum_loop drum_fill
}
<span class="k">form</span> main = intro, verse, chorus, verse, chorus, bridge, chorus</div>
        </div>
        <div>
          <div class="h">Classic song without sections \${co(6, 'position:static')}</div>
          <div class="notice" style="max-width:760px"><span style="font-size:20px">&#9432;</span>
            <span>This song arranges patterns per channel and has no sections yet. Sections group what every channel plays into named parts such as Verse and Chorus. Nothing is converted automatically.</span>
            <span class="btn">Create first section</span></div>
        </div>
      </div>
    </div>
  </div>
</div>
\${BB.caption('02 Song page · 1920 × 1080', ['section buttons (selected = white outline)', 'form order', 'role lanes for the selected section', 'insertion marker while dragging a sequence from the Sequence Bank', 'resulting text, no new syntax', 'classic seq songs: explain and offer, never convert silently'])}\`;
`,
};
