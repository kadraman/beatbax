// Source for generated `02-song-page.html` — edit here, then run `node generate.mjs`.
// Simplified per issue #304 amendment: Song page is overview + navigation,
// not item-level editing. No bank drawer. Vertical channel list shows all
// hardware channels (bound + unbound greyed out) with instrument picker.
// Pattern chips are clickable — pat → Pattern page, seq → Sequence page.
// Spec 140: compact summary bar (name · tempo · chip · scale) with chevron
// toggle that expands/collapses the full Metadata + Settings panels.
// Spec 139: playback indicators — pulsing accent outline on the playing
// section button (static under reduced motion), solid accent on the current
// form chip. Amendment 2026-12-31: channel rows render the whole song in
// playback order (every form entry's role items concatenated); the sounding
// pattern chip gets a solid channel-colour fill + ring + glow on the exact
// sounding occurrence only (a repeated master pattern lights up just one of
// its child chips), and each sounding row labels the instrument sounding now
// by the chips. The displayed section follows playback (manual click
// overrides until the next section boundary).

// Inline SVG info icon (Heroicons v2 information-circle, MIT) — replaces the
// ⓘ codepoint, which macOS font fallback renders as a question mark. Sized by
// CSS (.info-icon svg / .notice-info svg), matching the Desktop app's
// design-system Icon.
const INFO_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="m11.25 11.25.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z"/></svg>';
// Chevron-down (Heroicons v2, MIT) — rotates 180° when expanded via CSS.
const CHEVRON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5"/></svg>';

export default {
  slug: '02-song-page',
  title: 'Desktop Mockup 02 - Song Page',
  widths: ['1024', '1280', '1920'],
  variants: [
    { suffix: 'overview-expanded', query: { expanded: '1' }, widths: ['1920'] },
    { suffix: 'playing', query: { playing: '1' }, widths: ['1920'] },
    { suffix: 'classic-empty', query: { view: 'classic' }, widths: ['1920'] },
    { suffix: 'nes-region', query: { chip: 'nes' }, widths: ['1920'] },
    { suffix: 'sms-region', query: { chip: 'sms' }, widths: ['1920'] },
    { suffix: 'collapsed-form', query: { collapsed: '1' }, widths: ['1920'] },
    { suffix: 'legacy-channels', query: { legacy: '1' }, widths: ['1920'] },
  ],
  style: `
  .song { padding: 14px 16px; display: grid; gap: 14px; align-content: start; position: relative; }
  /* Block headers: bold, bright, larger — distinct from field labels */
  .h { color: var(--text); text-transform: uppercase; font-size: 11px; font-weight: 700; letter-spacing: 1.2px; margin-bottom: 6px; display: flex; gap: 8px; align-items: center; }
  /* Spec 140: compact summary bar — single row, no wrap, chevron toggle */
  .summary-bar { display: flex; align-items: center; gap: 12px; padding: 6px 10px; border: 1px solid var(--edge); border-radius: 8px; background: var(--panel); font-size: 13px; min-height: 36px; }
  .summary-bar .summary-item { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .summary-bar .summary-item b { font-size: 9px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.8px; color: var(--muted); flex-shrink: 0; }
  .summary-bar .summary-name { font-weight: 700; flex-shrink: 1; }
  .summary-bar .summary-sep { color: var(--muted); flex-shrink: 0; user-select: none; }
  .summary-bar .summary-muted { color: var(--muted); }
  .summary-bar .chevron-btn { margin-left: auto; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border: 1px solid var(--edge); border-radius: 6px; background: transparent; color: var(--muted); cursor: pointer; padding: 0; }
  .summary-bar .chevron-btn:hover { color: var(--text); border-color: var(--muted); }
  .summary-bar .chevron-btn svg { width: 16px; height: 16px; display: block; transition: transform 0.15s ease; }
  .song.expanded .summary-bar .chevron-btn svg { transform: rotate(180deg); }
  /* Spec 140: collapsible overview detail — hidden when collapsed */
  .song-overview { display: none; }
  .song.expanded .song-overview { display: grid; gap: 14px; }
  .song-metadata, .song-settings { display: flex; flex-direction: column; gap: 8px; }
  /* Field labels: small, uppercase, muted, stacked above values */
  .metadata-fields { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px 24px; font-size: 13px; }
  .metadata-fields b, .settings-summary b { display: block; font-size: 9px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.8px; color: var(--muted); margin-bottom: 2px; }
  .metadata-description { grid-column: 1 / -1; }
  .metadata-description [data-metadata-value] { white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.45; }
  .metadata-heading { display: flex; align-items: center; gap: 8px; }
  .metadata-heading .h { margin-bottom: 0; }
  .settings-summary { display: flex; flex-wrap: wrap; gap: 8px 32px; font-size: 13px; }
  .settings-summary > span { display: flex; flex-direction: column; }
  /* Vertical channel list (spec 133 decision 14) — full width, 4-column grid */
  .channel-list { display: flex; flex-direction: column; gap: 6px; }
  .channel-row { display: grid; grid-template-columns: 28px 200px 160px minmax(0, 1fr); align-items: center; gap: 10px; padding: 8px 12px; border: 1px solid var(--edge); border-radius: 8px; background: var(--panel); }
  .channel-row.unbound { opacity: 0.45; }
  .channel-row .chnum { display: inline-grid; place-items: center; width: 20px; height: 20px; border-radius: 4px; background: var(--ch-color, var(--accent)); color: var(--ink-on-accent); font-weight: 800; font-size: 11px; }
  .channel-hw { display: grid; gap: 2px; min-width: 0; }
  .channel-hw b { font-size: 12px; font-weight: 700; }
  .channel-hw small { color: var(--muted); font-size: 10px; line-height: 1.35; overflow-wrap: break-word; }
  .channel-default-inst { display: grid; gap: 2px; min-width: 0; }
  .channel-field-label { font-size: 9px; text-transform: uppercase; letter-spacing: 0.5px; color: var(--muted); }
  .channel-default-inst select { font: inherit; font-size: 11px; padding: 2px 6px; border: 1px solid var(--edge); border-radius: 6px; background: var(--panel); color: var(--text); width: 100%; }
  .channel-plays { display: grid; gap: 4px; min-width: 0; }
  .channel-plays .role-tag { color: var(--muted); font-size: 10px; font-style: italic; }
  .channel-plays small { color: var(--muted); font-size: 10px; }
  /* Pattern chips: clickable, channel-colored tag boxes */
  .pattern-chips { display: flex; flex-wrap: wrap; gap: 4px; }
  .pattern-chip { display: inline-flex; align-items: center; padding: 2px 8px; border: 1px solid var(--ch-color, var(--accent)); border-radius: 6px; background: color-mix(in srgb, var(--ch-color, var(--accent)) 18%, transparent); color: var(--text); font-size: 11px; font-family: inherit; cursor: pointer; white-space: nowrap; line-height: 1.4; }
  .pattern-chip:hover { background: color-mix(in srgb, var(--ch-color, var(--accent)) 32%, transparent); }
  /* Spec 139: playback indicators — distinct from the --sel
   selection vocabulary. The playing section pulses (disabled under reduced
   motion, where the static accent outline remains); form chip and pattern
   chip indicators are static. Amendment 2026-12-31: the sounding chip is a
   solid channel-colour fill + 2px ring + glow on the exact occurrence. */
  .secbtn.playing { outline: 2px solid var(--accent); outline-offset: 1px; background: color-mix(in srgb, var(--accent) 14%, var(--panel-2)); animation: bb-playing-pulse 1.2s ease-in-out infinite; }
  @keyframes bb-playing-pulse { 0%, 100% { outline-color: var(--accent); } 50% { outline-color: color-mix(in srgb, var(--accent) 30%, transparent); } }
  @media (prefers-reduced-motion: reduce) { .secbtn.playing { animation: none; } }
  .form .f.playing { background: var(--accent); border-color: var(--accent); color: var(--ink-on-accent); font-weight: 700; }
  .pattern-chip.playing { background: var(--ch-color, var(--accent)); border-color: var(--ch-color, var(--accent)); color: var(--ink-on-accent); font-weight: 700; box-shadow: 0 0 0 2px var(--ch-color, var(--accent)), 0 0 12px color-mix(in srgb, var(--ch-color, var(--accent)) 55%, transparent); }
  .playing-inst { font-size: 10px; font-weight: 700; letter-spacing: 0.2px; color: var(--accent); }
  .empty-state { display: none; }
  .song.classic .structured-only { display: none; }
  .song.classic .empty-state { display: block; }
  /* Section repeat count as a corner tag (issue #304 UX fix) */
  .secbtn { position: relative; }
  .secbtn .repeat-tag { position: absolute; top: -6px; right: -6px; display: inline-block; padding: 1px 6px; border-radius: 999px; background: var(--accent); color: var(--ink-on-accent); font-size: 10px; font-weight: 800; letter-spacing: 0; line-height: 1.4; pointer-events: none; }
  /* Form drag insertion marker (issue #304 UX fix) */
  .form { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
  .form-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .form-name { color: var(--muted); text-transform: uppercase; font-size: 10px; letter-spacing: 1px; font-weight: 700; flex-shrink: 0; min-width: 48px; }
  .info-icon { display: inline-flex; align-items: center; justify-content: center; width: 14px; height: 14px; border-radius: 50%; color: var(--muted); cursor: help; flex-shrink: 0; }
  .info-icon svg { width: 14px; height: 14px; display: block; }
  .info-icon:hover { color: var(--text); }
  .notice-info { width: 20px; height: 20px; flex: 0 0 auto; }
  .notice-info svg { width: 20px; height: 20px; display: block; }
  .form .insert-marker { display: inline-block; width: 3px; align-self: stretch; min-height: 24px; margin: 0 2px; background: var(--sel); border-radius: 2px; box-shadow: 0 0 8px var(--sel); position: relative; vertical-align: middle; }
  .form .insert-marker::before, .form .insert-marker::after { content: ""; position: absolute; left: -4px; border: 5.5px solid transparent; }
  .form .insert-marker::before { top: -5px; border-top-color: var(--sel); }
  .form .insert-marker::after { bottom: -5px; border-bottom-color: var(--sel); }
  /* Collapsed: Sections and Form merged when identical */
  .song.collapsed .form-block { display: none; }
`,
  script: `
const co = BB.co;
const query = new URLSearchParams(location.search);
const width = Number(query.get('w') || 1920);
const height = ({ 1024: 700, 1280: 900, 1920: 1080 })[width] || 1080;
const classic = query.get('view') === 'classic';
const collapsed = query.get('collapsed') === '1';
const expanded = query.get('expanded') === '1';
const playing = query.get('playing') === '1';
const legacy = query.get('legacy') === '1';
const isNes = query.get('chip') === 'nes';
const isSms = query.get('chip') === 'sms';
const hasRegion = isNes || isSms;
const chip = isNes ? 'NES' : isSms ? 'SMS' : 'Game Boy';
const nesChannels = [
  { id: 1, name: 'Pulse 1' }, { id: 2, name: 'Pulse 2' }, { id: 3, name: 'Triangle' },
  { id: 4, name: 'Noise' }, { id: 5, name: 'DMC' },
];
const smsChannels = [
  { id: 1, name: 'Tone 1' }, { id: 2, name: 'Tone 2' },
  { id: 3, name: 'Tone 3' }, { id: 4, name: 'Noise' },
];
const variants = (params) => {
  const next = new URLSearchParams(query);
  for (const [key, value] of Object.entries(params)) next.set(key, value);
  return '?' + next.toString();
};

// Hardware channel definitions per chip (spec 133 decision 14).
// Labels match @beatbax/ui-tokens/channel-meta; descriptions are additive.
const HW_CHANNELS = {
  gameboy: [
    { n: 1, name: 'Pulse 1', desc: 'Square wave with frequency sweep · lead melodies, harmonies', color: '#569cd6' },
    { n: 2, name: 'Pulse 2', desc: 'Square wave (no sweep) · counterpoint, arpeggios', color: '#9cdcfe' },
    { n: 3, name: 'Wave', desc: '32-sample wavetable · bass lines, sampled instruments', color: '#4ec9b0' },
    { n: 4, name: 'Noise', desc: 'LFSR noise generator · percussion, sound effects', color: '#ce9178' },
  ],
  nes: [
    { n: 1, name: 'Pulse 1', desc: 'Square + sweep · lead melodies', color: '#569cd6' },
    { n: 2, name: 'Pulse 2', desc: 'Square · harmony, arpeggios', color: '#9cdcfe' },
    { n: 3, name: 'Triangle', desc: 'Triangle wave · bass lines', color: '#4ec9b0' },
    { n: 4, name: 'Noise', desc: 'LFSR noise · percussion', color: '#ce9178' },
    { n: 5, name: 'DMC', desc: 'Delta modulation samples · drums, voices', color: '#dcdcaa' },
  ],
  sms: [
    { n: 1, name: 'Tone 1', desc: 'Square wave · lead melodies', color: '#569cd6' },
    { n: 2, name: 'Tone 2', desc: 'Square wave · harmony', color: '#9cdcfe' },
    { n: 3, name: 'Tone 3', desc: 'Square wave · bass lines', color: '#4ec9b0' },
    { n: 4, name: 'Noise', desc: 'LFSR noise · percussion, effects', color: '#ce9178' },
  ],
};
const hwChannels = HW_CHANNELS[isNes ? 'nes' : isSms ? 'sms' : 'gameboy'];

// Channel bindings: role + default instrument per channel.
// key = channel number; null = unbound (greyed out). The legacy variant
// carries a flat item list; the structured variant derives chips from the
// mockup song below.
const INSTRUMENTS = ['melody', 'harmony', 'bass2', 'snare', 'pad', 'arp'];
const boundChannels = legacy ? {
  1: { role: 'mel', inst: 'melody', items: [
    { name: 'phrase_a', kind: 'pat', section: 'theme' }, { name: 'phrase_b', kind: 'pat', section: 'theme' },
    { name: 'phrase_a', kind: 'pat', section: 'theme' }, { name: 'phrase_b', kind: 'pat', section: 'theme' },
  ]},
  2: { role: 'harm', inst: 'harmony', items: [
    { name: 'harm_a', kind: 'pat', section: 'theme' }, { name: 'harm_b', kind: 'pat', section: 'theme' },
    { name: 'harm_a', kind: 'pat', section: 'theme' }, { name: 'harm_b', kind: 'pat', section: 'theme' },
  ]},
  3: { role: 'bass', inst: 'bass2', items: [
    { name: 'bass_a', kind: 'pat', section: 'theme' }, { name: 'bass_b', kind: 'pat', section: 'theme' },
  ]},
  4: null,
} : {
  1: { role: 'mel', inst: 'melody' },
  2: { role: 'harm', inst: 'harmony' },
  3: { role: 'bass', inst: 'bass2' },
  4: { role: 'perc', inst: 'snare' },
};

// Spec 139 amendment (2026-12-31): the mockup song behind the channel rows.
// Channel rows render the WHOLE SONG in playback order — every form entry's
// role items concatenated, repeated entries repeating chips. An item may
// carry an :inst() override (object form) for the sounding-instrument
// label. SONG_FORM mirrors the Form row rendered below.
const SONG_SECTIONS = {
  theme: {
    mel: ['phrase_a', 'phrase_b'],
    harm: ['harm_a', 'harm_b'],
    bass: ['bass_a'],
    perc: ['drums_a'],
  },
  build: {
    mel: [{ name: 'phrase_a', inst: 'pad' }, 'phrase_riser'],
    harm: ['harm_riser', 'harm_fill'],
    bass: ['bass_b', 'bass_arp'],
    perc: ['drums_b', 'drums_anchor'],
  },
  turn: {
    mel: ['phrase_fill', 'phrase_end'],
    harm: ['harm_b'],
    bass: ['bass_fill'],
    perc: ['drums_b'],
  },
  reprise: {
    mel: ['phrase_a', 'phrase_b'],
    harm: ['harm_a', 'harm_b'],
    bass: ['bass_a', 'bass_b'],
    perc: ['drums_anchor'],
  },
  reprise_copy: {
    mel: ['phrase_end'],
    harm: ['harm_fill'],
    bass: ['bass_arp'],
    perc: ['drums_a'],
  },
};
const SONG_FORM = ['theme', 'build', 'turn', 'build', 'reprise', 'reprise_copy', 'turn'];

// Whole-song chips in playback order for a channel binding.
function songChips(binding) {
  if (binding.items) return binding.items; // legacy: flat list
  const chips = [];
  for (const sectionName of SONG_FORM) {
    for (const item of SONG_SECTIONS[sectionName]?.[binding.role] ?? []) {
      const entry = typeof item === 'string' ? { name: item } : item;
      chips.push({ name: entry.name, kind: 'pat', section: sectionName, inst: entry.inst });
    }
  }
  return chips;
}

// Playing example: the first build form entry sounds; per channel the
// sounding occurrence is item 0 of that entry. Ch1's sounding chip is
// phrase_a — a master pattern with several child occurrences in the row;
// only this occurrence is highlighted, and its :inst(pad) override shows
// in the sounding-instrument label (the channel default is melody).
const PLAYING_ENTRY = 1;

const channelRows = hwChannels.map((hw) => {
  const bound = boundChannels[hw.n];
  const unbound = !bound;
  const currentInst = bound ? bound.inst : '';
  const instSelect = '<select aria-label="Default instrument for ' + hw.name + '">'
    + '<option value=""' + (currentInst ? '' : ' selected') + '>— none —</option>'
    + INSTRUMENTS.map((i) => '<option value="' + i + '"' + (currentInst === i ? ' selected' : '') + '>' + i + '</option>').join('')
    + '</select>';
  // Pattern chips — clickable, channel-colored, whole song in playback order.
  let plays;
  if (!bound) {
    plays = '<small>Not bound in this song</small>';
  } else {
    const chips = songChips(bound);
    // Sounding occurrence (mirrors the app derivation: form-entry start +
    // item index within the entry) and its sounding instrument.
    let soundingIndex = -1;
    let soundingInst = null;
    if (playing && !legacy) {
      let cursor = 0;
      for (let e = 0; e < SONG_FORM.length; e++) {
        const items = SONG_SECTIONS[SONG_FORM[e]]?.[bound.role] ?? [];
        if (e === PLAYING_ENTRY) {
          if (items.length > 0) {
            soundingIndex = cursor;
            const entry = typeof items[0] === 'string' ? { name: items[0] } : items[0];
            soundingInst = entry.inst ?? bound.inst;
          }
          break;
        }
        cursor += items.length;
      }
    }
    const chipsHtml = chips.map((item, index) =>
      '<button type="button" class="pattern-chip' + (index === soundingIndex ? ' playing' : '') + '" title="'
      + item.section + ' · '
      + (item.kind === 'seq' ? 'Open sequence ' : 'Edit pattern ')
      + item.name + '">' + item.name + '</button>'
    ).join('');
    plays = '<span class="role-tag">' + bound.role + '</span>'
      + (soundingInst ? '<span class="playing-inst" title="Instrument sounding now">' + soundingInst + '</span>' : '')
      + '<div class="pattern-chips">' + chipsHtml + '</div>';
  }
  return '\\n  <div class="channel-row' + (unbound ? ' unbound' : '') + '" style="--ch-color:' + hw.color + '">'
    + '\\n    <span class="chnum">' + hw.n + '</span>'
    + '\\n    <div class="channel-hw"><b>' + hw.name + '</b><small>' + hw.desc + '</small></div>'
    + '\\n    <div class="channel-default-inst"><span class="channel-field-label">Default Instrument</span>' + instSelect + '</div>'
    + '\\n    <div class="channel-plays">' + plays + '</div>'
    + '\\n  </div>';
}).join('');

// Section buttons with ×N corner tags.
const sections = [
  { name: 'Theme', steps: 16, times: 1, on: true },
  { name: 'Build', steps: 64, times: 2, playing: true },
  { name: 'Turn', steps: 64, times: 2 },
  { name: 'Reprise', steps: 32, times: 1 },
  { name: 'Reprise_copy', steps: 32, times: 1 },
];
const sectionButtons = sections.map((s) => \`
  <div class="secbtn\${s.on ? ' on' : ''}\${playing && s.playing ? ' playing' : ''}">\${s.times > 1 ? \`<span class="repeat-tag">×\${s.times}</span>\` : ''}\${s.name}</div>\`).join('');

// Form chips with an insertion marker example (mid-drag).
const formChips = SONG_FORM;
const formHtml = formChips.map((name, i) => {
  const on = name === 'theme' ? ' on' : '';
  const play = playing && i === PLAYING_ENTRY ? ' playing' : '';
  const marker = i === 3 ? '<span class="insert-marker"></span>' : '';
  return \`\${marker}<span class="f\${on}\${play}">\${name}</span>\`;
}).join('');

document.getElementById('root').innerHTML = \`
<div class="frame" style="width:\${width}px;height:\${height}px">
  <div class="app">
    \${BB.topbar('Song', { chip, channels: isNes ? nesChannels : isSms ? smsChannels : undefined })}
    <div class="body">
      <div class="\${classic ? 'song classic' : ''}\${collapsed ? ' collapsed' : ''}\${expanded ? ' expanded' : ''} song">
        <div class="summary-bar">
          <span class="summary-item summary-name" title="Grassland Dash">Grassland Dash</span>
          <span class="summary-sep">·</span>
          <span class="summary-item"><b>Tempo</b>150 BPM</span>
          <span class="summary-sep">·</span>
          <span class="summary-item"><b>Chip</b>gameboy</span>
          <span class="summary-sep">·</span>
          <span class="summary-item summary-muted"><b>Scale</b>C major</span>
          <button type="button" class="chevron-btn" aria-label="\${expanded ? 'Collapse' : 'Expand'} metadata and settings" title="\${expanded ? 'Collapse' : 'Expand'} metadata and settings">${CHEVRON_SVG}</button>
        </div>
        <div class="song-overview">
          <section class="song-metadata">
            <div class="metadata-heading">
              <div class="h">Metadata</div>
            </div>
            <div class="metadata-fields" id="metadata-display">
              <span><b>Name</b><span data-metadata-value="name">Grassland Dash</span></span>
              <span><b>Artist</b><span data-metadata-value="artist">The BeatBax Team</span></span>
              <span><b>Tags</b><span data-metadata-value="tags">original, platformer, demo, effects</span></span>
              <span class="metadata-description"><b>Description</b><span data-metadata-value="description">An original upbeat platformer theme in G major. Inspired by the energetic spirit of classic 8-bit game soundtracks. Demonstrates arpeggio, portamento, pitchbend and vibrato effects across all four Game Boy channels.</span></span>
            </div>
          </section>
          <section class="song-settings" aria-labelledby="song-settings-title">
            <div class="metadata-heading">
              <h2 class="h" id="song-settings-title">Settings</h2>
            </div>
            <div class="settings-summary" id="settings-summary">
              <span><b>Tempo</b>150 BPM</span>
              <span><b>Chip</b>gameboy</span>
              \${hasRegion ? '<span><b>Region</b>NTSC</span>' : ''}
            </div>
          </section>
        </div>
        <div class="structured-only">
          <div class="h">Sections <span class="info-icon" title="The parts of this song. Double-click to open one in the Sequence page.">${INFO_SVG}</span> \${co(1, 'position:static')}</div>
          <div class="sections">
            \${sectionButtons}
            <div class="secbtn add">+ New section</div>
          </div>
        </div>
        <div class="structured-only form-block">
          <div class="h">Form <span class="info-icon" title="The order the parts play. The same part can appear more than once. Drag to reorder · right-click to duplicate or remove · double-click to open in the Sequence page.">${INFO_SVG}</span> \${co(2, 'position:static')}</div>
          <div class="form-row">
            <span class="form-name">Main</span>
            <div class="form">
              \${formHtml}
            </div>
          </div>
        </div>
        <div class="role-overview structured-only">
          <div class="h">Channels <span class="info-icon" title="Every hardware channel for this chip, with the patterns it plays across the whole song in playback order. Select an instrument to bind or change it. Click a pattern chip to edit it on the Pattern page.">${INFO_SVG}</span> \${co(3, 'position:static')}</div>
          <div class="channel-list">\${channelRows}</div>
        </div>
        <div class="empty-state">
          <div class="h">Classic song without sections \${co(4, 'position:static')}</div>
          <div class="notice" style="max-width:760px"><span class="notice-info">${INFO_SVG}</span>
            <span>This song arranges patterns per channel and has no sections yet. Sections group what every channel plays into named parts such as Verse and Chorus. Nothing is converted automatically.</span>
            <span class="btn">Create first section</span></div>
        </div>
      </div>
    </div>
  </div>
</div>
\${BB.caption('02 Song page · ' + width + ' × ' + height, [
  'Overview and navigation — item-level editing lives on the Sequence and Pattern pages.',
  'Spec 140: compact summary bar (name · tempo · chip · scale) with chevron toggle; Metadata/Settings panels are collapsed by default so Sections lead the page.',
  \`\<a href="\${variants({ expanded: '1' })}"\>Expanded example\</a\> · chevron reveals full Metadata + Settings panels above Sections.\`,
  \`\<a href="\${variants({ playing: '1' })}"\>Playing example\</a\> · spec 139: pulsing accent outline marks the playing section (static under reduced motion), solid accent the current form chip; channel rows show the whole song in playback order with the sounding occurrence highlighted (solid channel colour + ring + glow — a repeated master pattern lights up only its sounding child chip) and the sounding instrument labelled by the chips; the displayed section follows playback — a manual click overrides until the next section boundary.\`,
  'Sections pick a part to inspect; ×N tags show form repeats. Info icons show help on hover.',
  'Form shows the play order as an inline name prefix + chips; drag to reorder with insertion feedback.',
  'Double-click a section or form chip to open it in the Sequence page.',
  'Channels lists every hardware channel — default instrument dropdown, capability description, and clickable pattern chips in playback order across the whole song. Unbound channels are greyed out.',
  'Click a pattern chip to edit it on the Pattern page; click a sequence chip to open it on the Sequence page.',
  \`<a href="\${variants({ collapsed: '1' })}">Collapsed form example</a> · when every section appears once in order, the Form row is hidden.\`,
  \`<a href="\${variants({ legacy: '1' })}">Legacy channels example</a> · channels with bare patterns show pattern chips.\`,
  \`<a href="\${variants({ chip: 'nes' })}">NES</a> · <a href="\${variants({ chip: 'sms' })}">SMS</a> region examples · Game Boy does not use a region setting.\`,
])}\`;
`,
};
