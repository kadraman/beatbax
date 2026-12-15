// Source for generated `02-song-page.html` — edit here, then run `node generate.mjs`.
export default {
  slug: '02-song-page',
  title: 'Desktop Mockup 02 - Song Page',
  widths: ['1024', '1280', '1920'],
  variants: [
    { suffix: 'classic-empty', query: { view: 'classic' }, widths: ['1920'] },
    { suffix: 'metadata-edit', query: { metadata: 'edit' }, widths: ['1920'] },
    { suffix: 'settings-edit', query: { chip: 'nes', settings: 'edit' }, widths: ['1920'] },
    { suffix: 'nes-region', query: { chip: 'nes' }, widths: ['1920'] },
    { suffix: 'sms-region', query: { chip: 'sms' }, widths: ['1920'] },
  ],
  style: `
  .song { padding: 14px 16px; display: grid; gap: 14px; align-content: start; position: relative; }
  .h { color: var(--muted); text-transform: uppercase; font-size: 10px; letter-spacing: 1px; margin-bottom: 6px; display: flex; gap: 8px; align-items: center; }
  .sbtn-pos { position: relative; }
  .song-overview { display: grid; gap: 8px; max-inline-size: 960px; }
  .role-cards { display: grid; grid-template-columns: repeat(2, minmax(280px, 1fr)); gap: 10px; }
  .role-card { display: grid; grid-template-columns: 92px minmax(0, 1fr) auto; align-items: center; gap: 12px; min-height: 74px; padding: 10px 12px; border: 1px solid var(--edge); border-radius: 8px; background: var(--panel); }
  .role-name { display: flex; align-items: center; gap: 7px; color: var(--muted); font-size: 11px; }
  .sequence-ref { display: grid; gap: 4px; min-width: 0; }
  .sequence-ref b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sequence-ref small { color: var(--muted); font-size: 10px; }
  .drawer-hint { color: var(--muted); font-size: 10px; line-height: 1.4; }
  .song-metadata, .song-settings { border: 1px solid var(--edge); border-radius: 8px; background: var(--panel); padding: 10px 12px; }
  .metadata-fields { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px 18px; font-size: 11px; }
  .metadata-fields b, .settings-summary b { color: var(--muted); margin-right: 4px; }
  .metadata-description { grid-column: 1 / -1; display: grid; gap: 4px; }
  .metadata-description [data-metadata-value] { white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.45; }
  .metadata-heading { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
  .metadata-heading .h { margin-bottom: 0; }
  .metadata-heading .btn { margin-inline-start: auto; }
  .metadata-form { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 12px; }
  .metadata-form label { display: grid; gap: 5px; color: var(--muted); font-size: 10px; }
  .metadata-form .control-input { min-width: 0; }
  .metadata-form .metadata-description-field { grid-column: 1 / -1; }
  .metadata-form textarea.control-input { min-block-size: 96px; resize: vertical; line-height: 1.45; }
  .song-form-actions { grid-column: 1 / -1; display: flex; justify-content: flex-end; gap: 6px; }
  .settings-heading { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px; }
  .settings-heading .h { margin: 0; font-weight: normal; }
  .settings-heading .btn, .settings-form .btn { min-block-size: 24px; cursor: pointer; }
  .settings-summary { display: flex; flex-wrap: wrap; gap: 4px 16px; font-size: 11px; }
  .settings-form { display: grid; gap: 8px; max-inline-size: 720px; margin-block-start: 10px; }
  .settings-form .song-form-actions { justify-content: flex-start; }
  .settings-fields { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
  .setting-field { display: grid; gap: 5px; color: var(--muted); font-size: 10px; }
  .setting-field input { inline-size: 92px; }
  .scale-settings { min-width: 0; margin: 0; padding: 6px 8px 8px; border: 1px solid var(--edge); border-radius: 6px; display: flex; flex-wrap: wrap; gap: 8px 10px; }
  .scale-settings legend { padding-inline: 4px; color: var(--muted); font-size: 10px; }
  .settings-note { margin: 0; color: var(--muted); font-size: 11px; line-height: 1.4; }
  .empty-state { display: none; }
  .song.classic .structured-only { display: none; }
  .song.classic .empty-state { display: block; }
`,
  script: `
const co = BB.co;
const query = new URLSearchParams(location.search);
const width = Number(query.get('w') || 1920);
const height = ({ 1024: 700, 1280: 900, 1920: 1080 })[width] || 1080;
const classic = query.get('view') === 'classic';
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
const seqItem = (name, items, uses, extra = '', tag = '') => \`
  <div class="bank-item \${extra}" style="--ch:var(--bb-color-status-info)">
    <div class="row"><span class="name">\${name}</span>\${tag}\${uses === 0 ? '<span class="tag unused">Unused</span>' : ''}<span class="meta">\${uses === null ? '' : '×' + uses}</span></div>
    <div style="color:var(--muted);font-size:10px">\${items}</div>
  </div>\`;

const drawer = \`
  <aside class="drawer">
    <div class="drawer-head">
      <div class="seg"><span class="on">Sequences 8</span><span>Patterns → sequence</span></div>
      <div class="drawer-hint">Dropping a pattern onto a role creates a sequence; roles never contain bare patterns.</div>
      <div class="search">&#128269; Search sequences…</div>
      <div style="display:flex;gap:6px"><span class="btn small">+ New</span><span class="btn small">Group into sequence</span></div>
    </div>
    <div class="bank-title"><span>Authored</span><span>sort: name</span></div>
    \${seqItem('lead_hook', 'lead_b lead_a', 1)}
    \${seqItem('harmony_hook', 'harm_a*3', 1)}
    \${seqItem('bass_hook', 'bass_a bass_a', 1)}
    \${seqItem('drum_hook', 'drum_4 drum_fill', 1)}
    \${seqItem('unused_hook', 'hook_a hook_b', 0)}
    <div class="bank-title"><span>Generated from sections</span></div>
    \${seqItem('verse_mel', 'from section verse', null, 'readonly', '<span class="tag gen">generated</span>')}
    \${seqItem('chorus_mel', 'from section chorus', null, 'readonly', '<span class="tag gen">generated</span>')}
    \${seqItem('chorus_bass', 'from section chorus', null, 'readonly', '<span class="tag gen">generated</span>')}
  </aside>\`;

const roles = [
  { ch: 'ch1', n: 1, role: 'mel', sequence: 'lead_hook', patterns: 2, len: 32 },
  { ch: 'ch2', n: 2, role: 'harm', sequence: 'harmony_hook', patterns: 3, len: 48 },
  { ch: 'ch3', n: 3, role: 'bass', sequence: 'bass_hook', patterns: 2, len: 64 },
  { ch: 'ch4', n: 4, role: 'perc', sequence: 'drum_hook', patterns: 2, len: 20 },
];

const roleCards = roles.map((r, i) => \`
  <article class="role-card \${r.ch}">
    <div class="role-name"><span class="chnum">\${r.n}</span><b>\${r.role}</b></div>
    <div class="sequence-ref"><b>\${r.sequence}</b><small>\${r.patterns} patterns · \${r.len} steps</small></div>
    <button type="button" class="btn small">\${i === 0 ? co(4, 'position:static') : ''}Edit sequence</button>
  </article>\`).join('');

document.getElementById('root').innerHTML = \`
<div class="frame" style="width:\${width}px;height:\${height}px">
  <div class="app">
    \${BB.topbar('Song', { chip, channels: isNes ? nesChannels : isSms ? smsChannels : undefined })}
    <div class="body">
      \${drawer}
      <div class="\${classic ? 'song classic' : 'song'}">
        <div class="song-overview">
          <section class="song-metadata">
            <div class="metadata-heading">
              <div class="h">Song metadata</div>
              <button type="button" class="btn small" id="metadata-edit-button">Edit metadata</button>
            </div>
            <div class="metadata-fields" id="metadata-display">
              <span><b>Name</b> <span data-metadata-value="name">Crypt of Fallen Kings</span></span>
              <span><b>Artist</b> <span data-metadata-value="artist">BeatBax Team</span></span>
              <span><b>Tags</b> <span data-metadata-value="tags">demo, upbeat</span></span>
              <span class="metadata-description"><b>Description</b> <span data-metadata-value="description">A fast-paced chiptune soundtrack for exploring the moonlit ruins of an ancient city. Bright lead melodies and rolling percussion build through a tense bridge before returning to a triumphant chorus.</span></span>
            </div>
            <form class="metadata-form" id="metadata-form" aria-label="Edit song metadata" hidden>
              <label>Name <input class="control-input" name="name" value="Crypt of Fallen Kings"></label>
              <label>Artist <input class="control-input" name="artist" value="BeatBax Team"></label>
              <label>Tags (comma-separated) <input class="control-input" name="tags" value="demo, upbeat"></label>
              <label class="metadata-description-field">Description <textarea class="control-input" name="description" rows="4">A fast-paced chiptune soundtrack for exploring the moonlit ruins of an ancient city. Bright lead melodies and rolling percussion build through a tense bridge before returning to a triumphant chorus.</textarea></label>
              <div class="song-form-actions">
                <button type="button" class="btn small" id="metadata-cancel-button">Cancel</button>
                <button type="submit" class="btn small lit">Save changes</button>
              </div>
            </form>
          </section>
          <section class="song-settings" aria-labelledby="song-settings-title">
            <div class="settings-heading">
              <h2 class="h" id="song-settings-title">Song settings</h2>
              <button type="button" class="btn small" id="settings-edit-button" aria-controls="settings-form">Edit settings</button>
              <div class="settings-summary" id="settings-summary">
                <span><b>Tempo</b> 140 BPM</span>
                <span><b>Steps per bar</b> <span data-setting-value="steps"></span></span>
                <span><b>Scale</b> <span data-setting-value="scale"></span></span>
                <span><b>Chip</b> \${chip}</span>
                \${hasRegion ? '<span><b>Region</b> <span data-setting-value="region"></span></span>' : ''}
              </div>
            </div>
            <form class="settings-form" id="settings-form" aria-label="Edit song settings" hidden>
              <div class="settings-fields">
                <label class="setting-field" data-setting="steps">Steps per bar
                  <input class="control-input" type="number" value="4" step="1" required aria-describedby="steps-per-bar-help">
                </label>
                <fieldset class="scale-settings">
                  <legend>Scale</legend>
                  <label class="setting-field" data-setting="root">Root
                    \${BB.select('Scale root', 'C', [['C', 'C'], ['C#', 'C♯ / D♭'], ['D', 'D'], ['D#', 'D♯ / E♭'], ['E', 'E'], ['F', 'F'], ['F#', 'F♯ / G♭'], ['G', 'G'], ['G#', 'G♯ / A♭'], ['A', 'A'], ['A#', 'A♯ / B♭'], ['B', 'B']])}
                  </label>
                  <label class="setting-field" data-setting="mode">Mode
                    \${BB.select('Scale mode', 'major', [['major', 'Major'], ['minor', 'Minor'], ['dorian', 'Dorian'], ['phrygian', 'Phrygian'], ['lydian', 'Lydian'], ['mixolydian', 'Mixolydian'], ['locrian', 'Locrian'], ['pentatonic_major', 'Pentatonic major'], ['pentatonic_minor', 'Pentatonic minor'], ['blues', 'Blues'], ['chromatic', 'Chromatic']])}
                  </label>
                  <label class="setting-field" data-setting="enforcement">Enforcement
                    \${BB.select('Scale enforcement', 'warn', [['warn', 'Warn'], ['error', 'Error'], ['off', 'Off']])}
                  </label>
                </fieldset>
                \${hasRegion ? \`<label class="setting-field" data-setting="region">Region
                  \${BB.select('Chip region', 'ntsc', [['ntsc', 'NTSC'], ['pal', 'PAL']])}
                </label>\` : ''}
              </div>
              <p class="settings-note" id="steps-per-bar-help">Steps per bar changes bar grouping and numbering, not note timing.</p>
              <p class="settings-note">Edit tempo in the Transport bar and saved Song Volume on Mix.</p>
              <p class="settings-note">The chip is read-only: switching chips can invalidate instruments and channel assignments.</p>
              <div class="song-form-actions">
                <button type="button" class="btn small" id="settings-cancel-button">Cancel</button>
                <button type="submit" class="btn small lit">Save changes</button>
              </div>
            </form>
          </section>
        </div>
        <div class="sbtn-pos structured-only">
          <div class="h">Sections \${co(1, 'position:static')}</div>
          <div class="sections">
            <div class="secbtn">Intro<small>16 st · ×1</small></div>
            <div class="secbtn">Verse<small>64 st · ×2</small></div>
            <div class="secbtn on">Chorus<small>64 st · ×3</small></div>
            <div class="secbtn">Bridge<small>32 st · ×1</small></div>
            <div class="secbtn add">+ New section</div>
          </div>
        </div>
        <div class="structured-only">
          <div class="h">Form main \${co(2, 'position:static')} <span style="text-transform:none;letter-spacing:0">drag to reorder · right-click for duplicate / remove</span></div>
          <div class="form">
            <span class="f">Intro</span><span class="f">Verse</span><span class="f on">Chorus</span><span class="f">Verse</span><span class="f on">Chorus</span><span class="f">Bridge</span><span class="f on">Chorus</span>
            <span class="f" style="border-style:dashed;color:var(--muted)">+</span>
          </div>
        </div>
        <div class="role-overview structured-only">
          <div class="h">Chorus roles \${co(3, 'position:static')} <span style="text-transform:none;letter-spacing:0">one sequence per role · edit its patterns on the Sequence page</span></div>
          <div class="role-cards">\${roleCards}</div>
        </div>
        <div class="empty-state">
          <div class="h">Classic song without sections \${co(4, 'position:static')}</div>
          <div class="notice" style="max-width:760px"><span style="font-size:20px">&#9432;</span>
            <span>This song arranges patterns per channel and has no sections yet. Sections group what every channel plays into named parts such as Verse and Chorus. Nothing is converted automatically.</span>
            <span class="btn">Create first section</span></div>
        </div>
      </div>
    </div>
  </div>
</div>
\${BB.caption('02 Song page · ' + width + ' × ' + height, [
  'Sections select the arrangement shown below; classic songs have a separate empty state.',
  'Form shows the section order.',
  'Each role references one sequence.',
  'Edit sequence opens the pattern arrangement on the Sequence page.',
  'Edit metadata opens fields in place; Description is full-length and multiline, and tags are comma-separated.',
  \`<a href="\${variants({ chip: 'nes', settings: 'edit' })}">Edit settings example</a> · The controls open below the summary. Save and Cancel preview the interaction without writing to the song.\`,
  \`<a href="\${variants({ chip: 'nes' })}">NES</a> · <a href="\${variants({ chip: 'sms' })}">SMS</a> region examples · Game Boy does not use a region setting.\`,
])}\`;
const metadataForm = document.getElementById('metadata-form');
const metadataDisplay = document.getElementById('metadata-display');
const metadataEditButton = document.getElementById('metadata-edit-button');
const metadataValues = () => Object.fromEntries(
  [...metadataDisplay.querySelectorAll('[data-metadata-value]')].map((element) => [
    element.dataset.metadataValue,
    element.textContent,
  ]),
);
const setMetadataEditing = (editing, focus = true) => {
  metadataDisplay.hidden = editing;
  metadataForm.hidden = !editing;
  metadataEditButton.hidden = editing;
  if (editing) {
    const values = metadataValues();
    for (const [key, value] of Object.entries(values)) metadataForm.elements.namedItem(key).value = value;
    if (focus) metadataForm.elements.namedItem('name').focus();
  } else if (focus) {
    metadataEditButton.focus();
  }
};
metadataEditButton.addEventListener('click', () => setMetadataEditing(true));
document.getElementById('metadata-cancel-button').addEventListener('click', () => setMetadataEditing(false));
metadataForm.addEventListener('submit', (event) => {
  event.preventDefault();
  for (const [key, value] of new FormData(metadataForm)) {
    metadataDisplay.querySelector(\`[data-metadata-value="\${key}"]\`).textContent = value;
  }
  setMetadataEditing(false);
});
if (query.get('metadata') === 'edit') setMetadataEditing(true, false);

const settingsForm = document.getElementById('settings-form');
const settingsSummary = document.getElementById('settings-summary');
const settingsEditButton = document.getElementById('settings-edit-button');
const settingsInputs = [...settingsForm.querySelectorAll('.control-input')];
const settingInput = (key) => settingsForm.querySelector(\`[data-setting="\${key}"] .control-input\`);
const stepsInput = settingInput('steps');
const optionLabel = (key) => settingInput(key).selectedOptions[0].label;
const updateSettingsSummary = () => {
  const put = (key, value) => {
    settingsSummary.querySelector(\`[data-setting-value="\${key}"]\`).textContent = value;
  };
  put('steps', stepsInput.value);
  put('scale', \`\${settingInput('root').value} \${optionLabel('mode')} (\${optionLabel('enforcement')})\`);
  if (hasRegion) put('region', optionLabel('region'));
};
let settingsBeforeEdit = [];
const openSettings = (focus = true) => {
  settingsBeforeEdit = settingsInputs.map((input) => input.value);
  settingsEditButton.hidden = true;
  settingsForm.hidden = false;
  if (focus) stepsInput.focus();
};
const closeSettings = () => {
  settingsForm.hidden = true;
  settingsEditButton.hidden = false;
  settingsEditButton.focus();
};
settingsEditButton.addEventListener('click', () => openSettings());
document.getElementById('settings-cancel-button').addEventListener('click', () => {
  settingsInputs.forEach((input, index) => { input.value = settingsBeforeEdit[index]; });
  closeSettings();
});
settingsForm.addEventListener('submit', (event) => {
  event.preventDefault();
  updateSettingsSummary();
  closeSettings();
});
updateSettingsSummary();
if (query.get('settings') === 'edit') openSettings(false);
`,
};
