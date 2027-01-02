// The audition dock represents the existing Desktop preview contract (098/103).
function instrumentAudition(type) {
  const isSample = type === 'dmc';
  const isNoise = type === 'noise';
  const pitched = !isSample && !isNoise;
  const lowestOctave = 2;
  const highestOctave = 7;
  let octave = type === 'wave' ? 2 : 4;
  const pianoSlots = [
    [['C', 'a'], ['C#', 'w']],
    [['D', 's'], ['D#', 'e']],
    [['E', 'd']],
    [['F', 'f'], ['F#', 't']],
    [['G', 'g'], ['G#', 'y']],
    [['A', 'h'], ['A#', 'u']],
    [['B', 'j']],
  ];
  const pianoKey = ([degree, binding], oct) => `
    <button type="button" class="piano-key ${degree.includes('#') ? 'piano-sharp' : 'piano-natural'}" tabindex="-1"
      aria-label="Play ${degree}${oct}" data-preview="${degree}${oct}" data-binding="${binding}">
      <kbd>${binding.toUpperCase()}</kbd>${degree === 'C' ? `<span>C${oct}</span>` : ''}
    </button>`;
  const piano = `<div class="audition-piano" role="group" aria-label="Preview piano">
    ${Array.from({ length: highestOctave - lowestOctave + 1 }, (_, index) => {
      const oct = lowestOctave + index;
      return `<div class="piano-octave" data-octave="${oct}">
        ${pianoSlots.map((slot) => `<div class="piano-slot">${slot.map((key) => pianoKey(key, oct)).join('')}</div>`).join('')}
      </div>`;
    }).join('')}
  </div>`;
  const pads = `<div class="audition-pads">
    <button type="button" class="control-button audition-trigger" data-preview="${isSample ? 'Sample' : 'Hit'}"
      data-trigger aria-keyshortcuts="A Space">${isSample ? 'Trigger sample' : 'Trigger hit'} <kbd>A / Space</kbd></button>
    ${isNoise ? `<div class="noise-clock" role="group" aria-label="UGE noise clock, audition only">
      <span>UGE noise clock · audition only</span>
      <div class="control-row">${Array.from({ length: 7 }, (_, index) => {
        const note = `C-${index + 3}`;
        return `<button type="button" class="control-button" data-preview="${note}"
          aria-label="Audition noise clock ${note}">${note}</button>`;
      }).join('')}</div>
    </div>` : '<span>Designed rate 15 · guidance only</span>'}
  </div>`;
  const html = `<section class="instrument-audition" aria-labelledby="audition-title">
    <div class="audition-heading">
      <div class="control-row">
        <h2 id="audition-title">Audition</h2>
        ${pitched ? `<div class="octave-stepper" role="group" aria-label="Computer-key octave">
          <button type="button" class="control-button" data-shift-octave="-1" aria-label="Octave down" aria-keyshortcuts="Z">−</button>
          <output id="audition-octave">Octave ${octave}</output>
          <button type="button" class="control-button" data-shift-octave="1" aria-label="Octave up" aria-keyshortcuts="X">+</button>
        </div>
        <span class="audition-hint">Use the marked keys · <kbd>Z</kbd>/<kbd>X</kbd> shifts octave</span>`
        : `<span class="audition-hint">${isSample ? 'A MIDI note triggers the sample at its DMC rate.' : 'Trigger and MIDI use the instrument’s UGE base note: <b data-noise-base></b>.'}</span>`}
      </div>
      <div class="audition-midi control-row" role="group" aria-label="MIDI input">
        <label class="check-line"><input type="checkbox" id="audition-midi-enabled" checked> MIDI</label>
        <select class="control-input" aria-label="MIDI input device" id="audition-midi-device">
          <option value="">Select device…</option><option value="example" selected>Example MIDI keyboard</option>
        </select>
        <button type="button" class="control-button" id="audition-midi-refresh">Refresh</button>
        <span id="audition-midi-status" role="status">Example device</span>
      </div>
    </div>
    ${pitched ? piano : pads}
    <div class="audition-feedback"><span>Previews the current settings or draft</span><span data-audition-last></span></div>
  </section>`;

  function bind() {
    const dock = document.querySelector('.instrument-audition');
    const keyboard = dock.querySelector('.audition-piano');
    const keys = [...dock.querySelectorAll('.piano-key')];
    const trigger = dock.querySelector('[data-trigger]');
    const status = dock.querySelector('[data-audition-last]');
    const midiEnabled = dock.querySelector('#audition-midi-enabled');
    const midiDevice = dock.querySelector('#audition-midi-device');
    const midiRefresh = dock.querySelector('#audition-midi-refresh');
    const midiStatus = dock.querySelector('#audition-midi-status');
    let active;
    let heldKey;

    function release() {
      active?.classList.remove('active');
      active = undefined;
      heldKey = undefined;
    }
    function preview(button, hold = false) {
      release();
      status.textContent = `Preview: ${button.dataset.preview}`;
      if (hold) {
        active = button;
        active.classList.add('active');
      }
    }
    function focusableKey(button) {
      for (const key of keys) key.tabIndex = key === button ? 0 : -1;
    }
    function showOctave(delta = 0) {
      octave = Math.max(lowestOctave, Math.min(highestOctave, octave + delta));
      const selected = keyboard.querySelector(`[data-octave="${octave}"]`);
      const pianoFocused = keyboard.contains(document.activeElement);
      for (const group of keyboard.children) group.classList.toggle('mapped', group === selected);
      for (const key of keys) {
        if (selected.contains(key)) key.setAttribute('aria-keyshortcuts', key.dataset.binding.toUpperCase());
        else key.removeAttribute('aria-keyshortcuts');
      }
      const first = selected.querySelector('.piano-key');
      focusableKey(first);
      if (pianoFocused) first.focus({ preventScroll: true });
      keyboard.scrollLeft = selected.offsetLeft - (keyboard.clientWidth - selected.offsetWidth) / 2;
      dock.querySelector('#audition-octave').value = `Octave ${octave}`;
      dock.querySelector('[data-shift-octave="-1"]').disabled = octave === lowestOctave;
      dock.querySelector('[data-shift-octave="1"]').disabled = octave === highestOctave;
    }
    if (pitched) showOctave();

    dock.addEventListener('focusin', (event) => {
      if (event.target.matches('.piano-key')) focusableKey(event.target);
    });
    dock.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.dataset.shiftOctave) showOctave(Number(button.dataset.shiftOctave));
      if (button.dataset.preview) preview(button);
    });
    dock.addEventListener('pointerdown', (event) => {
      const button = event.target.closest('button[data-preview]');
      if (event.button !== 0 || !button) return;
      button.setPointerCapture(event.pointerId);
      preview(button, true);
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      dock.addEventListener(event, (event) => {
        if (active === event.target.closest('button[data-preview]')) release();
      });
    }
    keyboard?.addEventListener('keydown', (event) => {
      const current = keys.indexOf(event.target);
      if (current < 0) return;
      let next = current;
      if (event.key === 'ArrowLeft') next = Math.max(0, current - 1);
      else if (event.key === 'ArrowRight') next = Math.min(keys.length - 1, current + 1);
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = keys.length - 1;
      else return;
      event.preventDefault();
      keys[next].focus();
    });
    document.addEventListener('keydown', (event) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target.closest('input, select, textarea, [contenteditable]')) return;
      const key = event.key.toLowerCase();
      if (pitched && (key === 'z' || key === 'x')) {
        event.preventDefault();
        if (event.repeat) return;
        release();
        showOctave(key === 'z' ? -1 : 1);
        return;
      }
      let play;
      if (pitched) play = keyboard.querySelector(`.mapped [data-binding="${CSS.escape(key)}"]`);
      else if (key === 'a' || (key === ' ' && !event.target.closest('button, summary, a'))) play = trigger;
      if (!play) return;
      event.preventDefault();
      if (event.repeat) return;
      preview(play, true);
      heldKey = key;
    });
    document.addEventListener('keyup', (event) => {
      if (event.key.toLowerCase() === heldKey) release();
    });
    window.addEventListener('blur', release);

    function updateMidiState() {
      midiDevice.disabled = midiRefresh.disabled = !midiEnabled.checked;
      midiStatus.textContent = !midiEnabled.checked ? 'MIDI off' : midiDevice.value ? 'Example device' : 'No device selected';
    }
    midiEnabled.addEventListener('change', updateMidiState);
    midiDevice.addEventListener('change', updateMidiState);
    midiRefresh.addEventListener('click', () => { midiStatus.textContent = 'Desktop rescans for MIDI devices'; });
  }
  function showNoiseBase(note) {
    const dock = document.querySelector('.instrument-audition');
    dock.querySelector('[data-noise-base]').textContent = note;
    for (const button of dock.querySelectorAll('.noise-clock button')) {
      const current = button.dataset.preview === note;
      button.toggleAttribute('data-current-clock', current);
      button.setAttribute('aria-label', `Audition noise clock ${button.dataset.preview}${current ? ', instrument setting' : ''}`);
    }
  }
  return { html, bind, showNoiseBase };
}

function instrumentSubpatterns(current, instruments, open) {
  const maxRows = 64;
  const draftFields = [
    ['offset', 'Offset', 'type="number"'],
    ['vol', 'Vol', 'type="number" min="0" max="15"'],
    ['timbre', 'Timbre', 'type="number"'],
    ['fxCode', 'FX code', 'type="text" pattern="[0-9A-Fa-f]+" placeholder="C"'],
    ['fxParam', 'FX param', 'type="text" pattern="[0-9A-Fa-f]+" placeholder="0"'],
    ['jump', 'Jump', 'type="number" min="1"'],
  ];
  let draft = {
    name: current.subpattern ?? '',
    definitions: {
      kick_body: [{ empty: true }, { offset: 0, vol: 15 }, { offset: -2, vol: 12, jump: 4 }, { offset: -6, vol: 0, halt: true }],
      soft_decay: [{ offset: 0, vol: 12 }, { vol: 6 }, { vol: 0, halt: true }],
    },
  };
  let saved = structuredClone(draft);
  let panel;
  let editor;
  let macroFields;
  let lockNote;
  const html = `<details class="editor-section subpattern-section"${open ? ' open' : ''}>
    <summary><b>Subpattern</b><span data-subpattern-summary></span></summary>
    <div class="subpattern-body"></div>
  </details>`;
  const rowField = (key, label, attrs) => `<label>${label}<input class="control-input" ${attrs} data-row-field="${key}"></label>`;
  const checkField = (key, label) => `<label class="check-line"><input type="checkbox" data-row-field="${key}">${label}</label>`;

  function render(focus) {
    const { name, definitions } = draft;
    const attached = Boolean(name);
    panel.querySelector('[data-subpattern-summary]').textContent = name || 'None attached';
    macroFields.disabled = attached;
    lockNote.hidden = !attached;
    if (current.imported) {
      editor.textContent = 'Imported instrument. Copy into the song to edit its subpattern.';
      return;
    }
    const rows = definitions[name] ?? [];
    const attachNames = Object.keys(definitions).filter((choice) => choice !== name);
    const sharedWith = instruments.filter((item) => item !== current && item.subpattern === name).map((item) => item.key);
    editor.innerHTML = `
      <div class="control-row">
        <button type="button" class="control-button" data-subpat-action="create">Create subpattern</button>
        <select class="control-input" aria-label="Attach subpattern" data-attach-subpattern${attachNames.length ? '' : ' disabled'}>
          <option value="">Attach existing…</option>
          ${attachNames.map((choice) => `<option>${choice}</option>`).join('')}
        </select>
        ${attached ? `<button type="button" class="control-button" data-subpat-action="detach">Detach</button>
          <button type="button" class="control-button" data-subpat-action="reveal">Show definition</button>` : ''}
      </div>
      ${attached ? `<p>One row per tick. Offsets are relative to the note; jump targets start at row 1. Software macros are locked while attached.</p>
        ${sharedWith.length ? `<p><b>Shared with ${sharedWith.join(', ')}.</b> Edits affect every instrument using this definition.</p>` : ''}
        <div class="subpattern-rows">
          ${rows.map((row, index) => `<fieldset class="subpattern-row" data-subpat-row="${index}">
            <legend>Row ${index + 1}</legend>
            ${checkField('empty', 'Empty')}
            <fieldset class="subpattern-values"${row.empty ? ' disabled' : ''} aria-label="Row values">
              ${draftFields.map(([key, label, attrs]) => rowField(key, label, key === 'jump' ? `${attrs} max="${rows.length}"` : attrs)).join('')}
              ${checkField('halt', 'Halt')}
            </fieldset>
            <button type="button" class="control-button" data-subpat-action="remove"
              aria-label="Remove row ${index + 1}"${rows.length === 1 ? ' disabled' : ''}>Remove</button>
          </fieldset>`).join('')}
        </div>
        <div class="control-row"><button type="button" class="control-button" data-subpat-action="add"${rows.length >= maxRows ? ' disabled' : ''}>+ Add row</button>
          <span>${rows.length} / ${maxRows} rows</span></div>`
      : '<p>Create a new tick program or attach one from this song. Detaching keeps its definition.</p>'}`;
    for (const input of editor.querySelectorAll('[data-row-field]')) {
      const value = rows[Number(input.closest('[data-subpat-row]').dataset.subpatRow)][input.dataset.rowField];
      if (input.type === 'checkbox') input.checked = Boolean(value);
      else input.value = value ?? '';
    }
    if (focus) editor.querySelector(focus)?.focus();
  }

  function bind(form, onEdit, showMessage) {
    panel = form.querySelector('.subpattern-section');
    editor = panel.querySelector('.subpattern-body');
    macroFields = form.querySelector('.macro-fields');
    lockNote = form.querySelector('[data-macro-lock]');
    render();
    editor.addEventListener('click', (event) => {
      const button = event.target.closest('[data-subpat-action]');
      if (!button) return;
      const action = button.dataset.subpatAction;
      if (action === 'reveal') {
        showMessage(`Desktop reveals the ${draft.name} subpattern definition in Code.`);
        return;
      }
      let focus = '[data-subpat-action="create"]';
      if (action === 'create') {
        const base = `${current.key}_subpat`;
        let name = base;
        for (let suffix = 2; Object.hasOwn(draft.definitions, name); suffix++) name = `${base}${suffix}`;
        draft.name = name;
        draft.definitions[name] = [{ empty: true }];
      } else if (action === 'detach') {
        draft.name = '';
      } else {
        const rows = draft.definitions[draft.name];
        if (action === 'add') {
          rows.push({ empty: true });
          focus = `[data-subpat-row="${rows.length - 1}"] [data-row-field="empty"]`;
        } else {
          const index = Number(button.closest('[data-subpat-row]').dataset.subpatRow);
          rows.splice(index, 1);
          focus = `[data-subpat-row="${Math.min(index, rows.length - 1)}"] [data-row-field="empty"]`;
        }
      }
      render(focus);
      onEdit();
    });
  }

  function edit(input) {
    if (input.matches('[data-attach-subpattern]')) {
      if (!input.value) return false;
      draft.name = input.value;
      render('[data-attach-subpattern]');
    } else if (input.dataset.rowField) {
      const index = Number(input.closest('[data-subpat-row]').dataset.subpatRow);
      const rows = draft.definitions[draft.name];
      const key = input.dataset.rowField;
      if (key === 'empty') {
        rows[index] = input.checked ? { empty: true } : { offset: 0 };
        render(`[data-subpat-row="${index}"] [data-row-field="empty"]`);
      } else {
        rows[index][key] = input.type === 'checkbox' ? input.checked : input.value;
      }
    }
    return true;
  }

  return {
    html, bind, edit,
    remember: () => { saved = structuredClone(draft); },
    restore: () => { draft = structuredClone(saved); render(); },
  };
}

// Visual Instrument page, matching the shipped Desktop Visual Mode page (spec
// 128 decision log, 2027-01-01 rounds 1–3 + T021): section-tab nav with one
// visible panel; no instrument list panel (selection, rename, copy and delete
// live in the Banks drawer); no page titles; Name/Type in the Properties
// identity group; mockup-06 parameter vocabulary (label above control, enum
// selects, slider + exact value for ranges spanning >= 15); wave editing via
// painting, presets and the hex field (no per-sample number grid). The
// controls edit example data, never a .bax file.
function renderInstrument() {
  const query = new URLSearchParams(location.search);
  const instruments = [
    { key: 'lead', type: 'pulse1', channel: 1, uses: 4 },
    { key: 'harm', type: 'pulse2', channel: 2, uses: 2, subpattern: 'soft_decay' },
    { key: 'bass', type: 'wave', channel: 3, uses: 2 },
    { key: 'drums', type: 'noise', channel: 4, uses: 3, subpattern: 'kick_body' },
    { key: 'kit_lead', type: 'pulse1', uses: 0, imported: true, subpattern: 'kit_attack' },
  ];
  const types = { pulse1: 'Pulse 1', pulse2: 'Pulse 2', wave: 'Wave', noise: 'Noise', dmc: 'DMC' };
  const instrumentKey = query.get('instrument');
  const isNes = instrumentKey === 'snare';
  const list = isNes ? [{ key: 'snare', type: 'dmc', channel: 5, uses: 3 }] : instruments;
  const current = list.find(({ key }) => key === instrumentKey) ?? list[0];
  const allowedTypes = isNes ? ['dmc'] : ['pulse1', 'pulse2', 'wave', 'noise'];
  const requestedType = query.get('type');
  const type = !current.imported && allowedTypes.includes(requestedType) ? requestedType : current.type;
  const isPulse = type === 'pulse1' || type === 'pulse2';
  const hasSweep = type === 'pulse1';
  const hasEnvelope = isPulse || type === 'noise';
  const readOnly = Boolean(current.imported);
  let unappliedType = type !== current.type;
  function example(key) {
    const next = new URLSearchParams(query);
    next.set('instrument', key);
    next.delete('type');
    next.delete('panel');
    return '?' + next.toString();
  }

  // Sections mirror app-core listInstrumentEditorSections: Properties always;
  // Hardware when an envelope or sweep widget applies; Waveform for wave;
  // Macros and Subpattern for the Game Boy examples (the NES DMC example has
  // neither). Only the active panel is visible, as in the app.
  const sections = [{ id: 'properties', label: 'Properties' }];
  if (hasEnvelope || hasSweep) sections.push({ id: 'hardware', label: 'Hardware' });
  if (type === 'wave') sections.push({ id: 'waveform', label: 'Waveform' });
  if (!isNes) sections.push({ id: 'macros', label: 'Macros' }, { id: 'subpattern', label: 'Subpattern' });
  const requestedPanel = query.get('panel');
  const activePanel = sections.some((section) => section.id === requestedPanel) ? requestedPanel : 'properties';
  const panelAttrs = (id) => (id === activePanel ? '' : ' hidden');

  // Parameter vocabulary (mockup 06 / spec 128 T021): label above the control;
  // enums are named-choice selects; integer ranges spanning >= 15 pair a
  // slider with an exact number field; smaller ranges keep number fields.
  const duty = [['12.5', '12.5%'], ['12', '12%'], ['25', '25%'], ['50', '50%'], ['75', '75%']];
  const directions = [['down', 'Down'], ['up', 'Up'], ['flat', 'Flat']];
  const bitWidths = [['7', '7-bit'], ['15', '15-bit']];
  const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const defaultNotes = Array.from({ length: 84 }, (_, index) => `${noteNames[index % 12]}${1 + Math.floor(index / 12)}`);
  const ugeNotes = ['C-', 'C#', 'D-', 'D#', 'E-', 'F-', 'F#', 'G-', 'G#', 'A-', 'A#', 'B-'];
  const ugeBaseNotes = Array.from({ length: 73 }, (_, index) => `${ugeNotes[index % 12]}${3 + Math.floor(index / 12)}`);
  const typeSelect = `<select class="control-input" aria-label="Instrument type"${readOnly ? ' disabled' : ''}>
    ${allowedTypes.map((key) => `<option value="${key}"${key === type ? ' selected' : ''}>${types[key]}</option>`).join('')}
  </select>`;

  const voiceParams = isNes
    ? `<div class="parameter parameter-wide">
        <span class="parameter-label">DMC sample</span>
        <div class="control-row">
          <input class="control-input" aria-label="DMC sample" value="@nes/snare_tight">
          <button type="button" class="control-button" data-demo="Desktop opens the system file picker.">Browse…</button>
          <button type="button" class="control-button" data-demo="Desktop resolves the selected sample and reports its availability.">Check sample</button>
        </div>
      </div>
      ${BB.parameter('DMC rate', { value: 15, min: 0, max: 15, slider: true })}
      <label class="check-line parameter-check"><input type="checkbox" aria-label="DMC loop"> DMC loop</label>
      ${BB.parameter('DMC level', { value: 64, min: 0, max: 127, slider: true })}`
    : isPulse ? BB.parameter('Duty', { value: '50', choices: duty })
    : type === 'wave' ? BB.parameter('Wave volume', { value: '100', choices: [['0', '0%'], ['25', '25%'], ['50', '50%'], ['100', '100%']] })
    : BB.parameter('Noise width', { value: '7', choices: bitWidths });
  const defaultParams = (isNes ? '' : BB.parameter('GM program', { value: 81, min: 0, max: 127, slider: true }))
    + BB.parameter('Default note', { value: 'C4', choices: defaultNotes })
    + (type === 'noise' ? BB.parameter('UGE note', { value: 'C-6', choices: ugeBaseNotes }) : '');

  const propertiesPanel = `
    <div class="instrument-panel" data-panel="properties"${panelAttrs('properties')}>
      <h2 class="panel-heading">Properties</h2>
      <div class="instrument-identity">
        <label class="editor-field">Name
          <input class="control-input" name="instrument-name" value="${current.key}" readonly disabled
            title="Rename via the Banks drawer instrument item" aria-label="Instrument name — rename via the Banks drawer">
        </label>
        <label class="editor-field">Type
          ${typeSelect}
        </label>
      </div>
      <section class="props-group" aria-label="Voice properties">
        <h3>Voice</h3>
        <div class="parameters">${voiceParams}</div>
      </section>
      <section class="props-group" aria-label="Default note and program">
        <h3>Defaults</h3>
        <div class="parameters">${defaultParams}</div>
      </section>
    </div>`;

  const amplitudeBars = (values, max) => `<div class="sample-bars" aria-hidden="true">${
    values.map((value) => `<i style="height:${value * 100 / max}%"></i>`).join('')
  }</div>`;
  const hardwarePanel = (hasEnvelope || hasSweep) ? `
    <div class="instrument-panel" data-panel="hardware"${panelAttrs('hardware')}>
      <h2 class="panel-heading">Hardware</h2>
      ${hasEnvelope ? `<section class="editor-section" aria-label="Hardware envelope">
        <h3>Envelope</h3>
        <div class="parameters">
          ${BB.parameter('Initial volume', { value: 12, min: 0, max: 15, slider: true })}
          ${BB.parameter('Envelope direction', { value: 'down', choices: directions })}
          ${BB.parameter('Envelope period', { value: 2, min: 0, max: 7 })}
        </div>
        <p class="section-note">Shape preview for the example settings.</p>
        ${amplitudeBars([12, 10, 8, 6, 4, 2, 1, 0], 15)}
      </section>` : ''}
      ${hasSweep ? `<section class="editor-section" aria-label="Hardware sweep">
        <h3>Sweep</h3>
        <div class="parameters">
          ${BB.parameter('Sweep time', { value: 3, min: 0, max: 7 })}
          ${BB.parameter('Sweep direction', { value: 'up', choices: directions.slice(0, 2) })}
          ${BB.parameter('Sweep shift', { value: 2, min: 0, max: 7 })}
        </div>
      </section>` : ''}
    </div>` : '';

  const waveMax = 15;
  const initialSamples = Array.from({ length: 32 }, (_, index) =>
    Math.round(waveMax / 2 * (1 + Math.sin(index * Math.PI / 16))));
  const toHex = (values) => values.map((value) => value.toString(16)).join('');
  const waveformPanel = type === 'wave' ? `
    <div class="instrument-panel" data-panel="waveform"${panelAttrs('waveform')}>
      <h2 class="panel-heading">Waveform</h2>
      <section class="editor-section" aria-label="Waveform">
        <p>Click a sample to set its level, or drag across the waveform to draw. Presets and the hex field give exact entry.</p>
        <div class="wave-editor">
          <span class="wave-levels"><span>${waveMax}</span><span>0</span></span>
          <div class="wave-track" data-wave-track>
            ${initialSamples.map((value) => `<span class="wave-column"><i style="height:${value * 100 / waveMax}%"></i></span>`).join('')}
          </div>
          <div class="wave-footer"><span>32 samples · levels 0–${waveMax}</span><span data-wave-status></span></div>
        </div>
        <div class="control-row wave-presets" role="group" aria-label="Wave presets">
          ${[['sine', 'Sine'], ['square', 'Square'], ['saw', 'Saw'], ['triangle', 'Triangle']].map(([id, label]) =>
            `<button type="button" class="control-button" data-wave-preset="${id}">${label}</button>`).join('')}
        </div>
        <label class="editor-field wave-hex">Hex
          <input class="control-input" id="bb-inst-wave-hex" value="${toHex(initialSamples)}" maxlength="32"
            spellcheck="false" autocomplete="off" aria-label="Wave hex">
        </label>
      </section>
    </div>` : '';

  const macroY = (value, min, max) => 2 + 36 * (max - value) / (max - min);
  function macroPath(values, min, max) {
    return values.map((value, index) => {
      const y = macroY(value, min, max);
      const start = index === 0 ? `M0 ${y}` : `V${y}`;
      return `${start}H${180 * (index + 1) / values.length}`;
    }).join('');
  }
  const signedValue = (value) => value > 0 ? `+${value}` : String(value).replace('-', '−');
  const macroDescription = (values, signed) => `Steps in order: ${values.map(signed ? signedValue : String).join(', ')}${signed ? ' semitones' : ''}.`;
  const macro = (label, source, values, min, max) => `
    <details class="macro-row" data-macro>
      <summary aria-describedby="${source}-steps">
        <span class="macro-title"><b>${label}</b> <code>${source}</code></span>
        <span class="macro-status">${values.length} steps · <span data-loop-status>Loop</span></span>
        <span class="macro-preview" aria-hidden="true">
          <span class="macro-scale">
            <span>${min < 0 ? signedValue(max) : max}</span>${min < 0 ? '<span>0</span>' : ''}<span>${signedValue(min)}</span>
          </span>
          <svg viewBox="0 0 180 40" preserveAspectRatio="none" focusable="false">
            <line class="macro-zero" x1="0" x2="180" y1="${macroY(0, min, max)}" y2="${macroY(0, min, max)}"/>
            <path class="macro-shape" d="${macroPath(values, min, max)}"/>
          </svg>
        </span>
        <span class="macro-description" id="${source}-steps" aria-hidden="true">${macroDescription(values, min < 0)}</span>
      </summary>
      <div class="macro-body">
        <div class="macro-values">
          ${values.map((value, index) => `<label>Step ${index + 1}${BB.valueField(`${label} macro step ${index + 1}`, { value, min, max })}</label>`).join('')}
        </div>
        <label class="check-line"><input type="checkbox" data-macro-loop checked> Loop macro</label>
      </div>
    </details>`;
  const macrosPanel = !isNes ? `
    <div class="instrument-panel" data-panel="macros"${panelAttrs('macros')}>
      <h2 class="panel-heading">Macros</h2>
      <p class="section-note">Open a preview to edit step values or looping.</p>
      <p data-macro-lock hidden><b>Locked:</b> the attached subpattern takes precedence over software macros.</p>
      <fieldset class="macro-fields" aria-label="Software macro controls">
        ${macro('Volume', 'vol_env', [15, 12, 9, 6, 4], 0, 15)}
        ${isPulse ? macro('Duty', 'duty_env', [2, 2, 1, 1], 0, 3) : ''}
        ${macro('Arpeggio', 'arp_env', [0, 4, 7], -24, 24)}
        ${macro('Pitch', 'pitch_env', [0, -2, -4], -24, 24)}
      </fieldset>
    </div>` : '';

  const subpatterns = isNes ? null : instrumentSubpatterns(current, instruments, activePanel === 'subpattern');
  const subpatternPanel = subpatterns ? `
    <div class="instrument-panel" data-panel="subpattern"${panelAttrs('subpattern')}>
      <h2 class="panel-heading">Subpattern</h2>
      ${subpatterns.html}
    </div>` : '';

  const audition = instrumentAudition(type);
  const chip = isNes ? 'NES' : 'Game Boy';
  const channels = isNes ? ['Pulse 1', 'Pulse 2', 'Triangle', 'Noise', 'DMC'].map((name, index) => ({ id: index + 1, name })) : undefined;

  document.getElementById('root').innerHTML = `
    <div class="frame desktop-demo instrument-demo">
      <div class="app">
        ${BB.topbar('Instrument', { chip, channels })}
        <main class="instrument-workspace">
          <nav class="instrument-sections" aria-label="Instrument sections">
            ${sections.map((section) => `<button type="button" class="section-tab${section.id === activePanel ? ' on' : ''}"
              data-panel-target="${section.id}" aria-selected="${section.id === activePanel}">${section.label}</button>`).join('')}
            <div class="instrument-examples"><span>Examples</span>
              ${list.map((item) => `<a href="${example(item.key)}"${item === current ? ' aria-current="page"' : ''}>${item.key}</a>`).join('')}
              ${isNes ? `<a href="${example('lead')}">Game Boy instruments</a>` : `<a href="${example('snare')}">NES · DMC sample</a>`}
            </div>
          </nav>
          <section class="instrument-editor" aria-label="Instrument editor">
            ${readOnly ? `<div class="read-only-banner" role="note">
              <span>Imported instruments are read-only.</span>
              <button type="button" class="control-button" data-demo="Desktop copies the imported instrument into the song.">Copy into song</button>
            </div>` : ''}
            <form id="instrument-form">
              <fieldset class="instrument-fields"${readOnly ? ' disabled' : ''}>
                ${propertiesPanel}
                ${hardwarePanel}
                ${waveformPanel}
                ${macrosPanel}
                ${subpatternPanel}
              </fieldset>
            </form>
            ${audition.html}
            <footer class="instrument-commit">
              <label class="check-line"><input type="checkbox" id="instant-apply"${readOnly ? ' disabled' : ''}> Apply instrument changes as you edit (Live edit)</label>
              <span id="draft-state" role="status">${readOnly ? 'Read-only' : unappliedType ? 'Unapplied type change' : 'No unapplied changes'}</span>
              <div class="control-row">
                <button type="button" class="control-button" id="revert-instrument"${unappliedType && !readOnly ? '' : ' disabled'}>Revert</button>
                <button type="button" class="control-button primary" id="apply-instrument"${unappliedType && !readOnly ? '' : ' disabled'}>Apply</button>
              </div>
            </footer>
          </section>
        </main>
        <footer class="mock-status" role="status"><span id="instrument-message">Instrument settings · ${chip}</span><span>Illustrative song</span></footer>
      </div>
    </div>
    ${BB.caption('11 Instrument page · Desktop', [
      'Spec 128 decisions (2027-01-01): updated to the shipped Visual Mode page — section-tab nav with one visible panel replaces the single scrolling form (the 2026-12-31 structural-deviation amendment is resolved); the instrument list panel and page titles are gone (selection, rename, copy and delete live in the Banks drawer); Name/Type sit in the Properties identity group; parameters follow the mockup 06 vocabulary; the wave per-sample number grid is dropped (painting, presets, hex field); the "Writes to instrument" target caption was rejected and removed.',
      'Pick an example instrument from the nav rail (mockup scaffolding — the real picker is the Banks drawer) to see its chip-specific sections.',
      'Only the active section panel is shown; the section tabs switch panels without leaving the page.',
      'Sliders pair with exact values for ranges spanning 15 or more; smaller ranges and enums keep number fields and named-choice selects.',
      'Software macro previews follow the step values. Signed offsets are shown above and below zero.',
      'Game Boy subpatterns are edited as tick rows. Attaching one locks software macros; Noise keeps its UGE note separate from audition.',
      'Audition demonstrates computer-key interaction and MIDI controls. This mockup does not play audio, connect to hardware, or write a song.',
    ])}`;

  audition.bind();
  const form = document.getElementById('instrument-form');
  const message = document.getElementById('instrument-message');
  const apply = document.getElementById('apply-instrument');
  const revert = document.getElementById('revert-instrument');
  const instant = document.getElementById('instant-apply');
  const draft = document.getElementById('draft-state');
  const ugeNote = form.querySelector('[aria-label="UGE note"]');
  const waveTrack = form.querySelector('[data-wave-track]');
  const waveStatus = form.querySelector('[data-wave-status]');
  const hexInput = form.querySelector('#bb-inst-wave-hex');
  const waveColumns = waveTrack ? [...waveTrack.querySelectorAll('.wave-column')] : [];
  let waveSamples = [...initialSamples];
  let savedWave = [...initialSamples];

  // Section tabs switch panels without leaving the page (the app renders all
  // sections and shows only the active one).
  for (const tab of document.querySelectorAll('[data-panel-target]')) {
    tab.addEventListener('click', () => {
      const id = tab.dataset.panelTarget;
      for (const other of document.querySelectorAll('[data-panel-target]')) {
        const on = other === tab;
        other.classList.toggle('on', on);
        other.setAttribute('aria-selected', String(on));
      }
      for (const panel of document.querySelectorAll('.instrument-panel')) {
        panel.hidden = panel.dataset.panel !== id;
      }
      document.querySelector(`.instrument-panel[data-panel="${id}"] details`)?.setAttribute('open', '');
    });
  }

  function renderWave() {
    waveColumns.forEach((column, index) => {
      column.firstElementChild.style.height = `${waveSamples[index] * 100 / waveMax}%`;
    });
    if (hexInput && document.activeElement !== hexInput) hexInput.value = toHex(waveSamples);
  }
  function setWave(next) {
    waveSamples = next;
    renderWave();
    updateDraftState();
  }

  if (waveTrack && !readOnly) {
    let stroke;
    function paintAt(event) {
      const { left, top, width, height } = waveTrack.getBoundingClientRect();
      const index = Math.max(0, Math.min(waveSamples.length - 1, Math.floor((event.clientX - left) / width * waveSamples.length)));
      const level = Math.max(0, Math.min(waveMax, Math.round((1 - (event.clientY - top) / height) * waveMax)));
      const previous = stroke.sample ?? { index, level };
      const distance = index - previous.index;
      for (let i = Math.min(previous.index, index); i <= Math.max(previous.index, index); i++) {
        waveSamples[i] = distance
          ? Math.round(previous.level + (level - previous.level) * (i - previous.index) / distance)
          : level;
      }
      stroke.sample = { index, level };
      renderWave();
      waveStatus.textContent = `Sample ${index + 1} · level ${waveSamples[index]}`;
      updateDraftState();
    }
    waveTrack.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || stroke) return;
      event.preventDefault();
      stroke = { pointerId: event.pointerId };
      waveTrack.setPointerCapture(event.pointerId);
      paintAt(event);
    });
    waveTrack.addEventListener('pointermove', (event) => {
      if (stroke?.pointerId === event.pointerId) paintAt(event);
    });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      waveTrack.addEventListener(end, (event) => {
        if (stroke?.pointerId === event.pointerId) stroke = undefined;
      });
    }
  }

  for (const button of document.querySelectorAll('[data-wave-preset]')) {
    button.addEventListener('click', () => {
      const kind = button.dataset.wavePreset;
      setWave(Array.from({ length: 32 }, (_, index) => {
        if (kind === 'sine') return Math.round(waveMax / 2 * (1 + Math.sin(index * Math.PI / 16)));
        if (kind === 'square') return index < 16 ? waveMax : 0;
        if (kind === 'saw') return Math.round(waveMax * index / 31);
        return index < 16 ? Math.round(waveMax * index / 15) : Math.round(waveMax * (31 - index) / 15);
      }));
      message.textContent = `Wave preset applied: ${button.textContent}`;
    });
  }
  hexInput?.addEventListener('blur', () => { hexInput.value = toHex(waveSamples); });

  function updateMacro(row) {
    row.querySelector('[data-loop-status]').textContent = row.querySelector('[data-macro-loop]').checked ? 'Loop' : 'No loop';
    const inputs = [...row.querySelectorAll('.macro-values input')];
    if (inputs.some((input) => !input.validity.valid || !Number.isFinite(input.valueAsNumber))) return;
    const min = Number(inputs[0].min);
    const max = Number(inputs[0].max);
    const values = inputs.map((input) => input.valueAsNumber);
    row.querySelector('.macro-shape').setAttribute('d', macroPath(values, min, max));
    row.querySelector('.macro-description').textContent = macroDescription(values, min < 0);
  }
  function rememberEdit() {
    savedWave = [...waveSamples];
    if (ugeNote) {
      const selectedNote = ugeNote.value;
      for (const option of ugeNote.options) option.defaultSelected = option.value === selectedNote;
    }
    subpatterns?.remember();
  }
  function showDraft(dirty) {
    apply.disabled = revert.disabled = !dirty;
    draft.textContent = dirty ? 'Unapplied changes' : 'No unapplied changes';
  }
  function updateDraftState() {
    if (!instant.checked || !form.checkValidity()) {
      showDraft(true);
      return;
    }
    rememberEdit();
    showDraft(false);
    message.textContent = 'Live edit · example changes applied';
  }
  subpatterns?.bind(form, updateDraftState, (text) => { message.textContent = text; });
  if (ugeNote) audition.showNoiseBase(ugeNote.value);
  form.addEventListener('submit', (event) => event.preventDefault());
  form.addEventListener('input', (event) => {
    if (event.target.tagName === 'SELECT' && event.target.getAttribute('aria-label') === 'Instrument type') {
      const next = new URLSearchParams(query);
      next.set('instrument', current.key);
      next.set('type', event.target.value);
      location.search = next.toString();
      return;
    }
    if (event.target === hexInput) {
      const cleaned = event.target.value.replace(/[^0-9A-Fa-f]/g, '').slice(0, 32);
      event.target.value = cleaned;
      setWave(cleaned.padEnd(32, '0').split('').map((char) => parseInt(char, 16)));
      return;
    }
    if (subpatterns && !subpatterns.edit(event.target)) return;
    if (event.target === ugeNote) audition.showNoiseBase(ugeNote.value);
    const macroRow = event.target.closest('[data-macro]');
    if (macroRow) updateMacro(macroRow);
    updateDraftState();
  });
  apply.addEventListener('click', () => {
    const invalidSubpattern = form.querySelector('.subpattern-section :invalid');
    if (invalidSubpattern) invalidSubpattern.closest('details').open = true;
    if (!form.reportValidity()) return;
    rememberEdit();
    unappliedType = false;
    showDraft(false);
    message.textContent = 'Example changes applied';
  });
  revert.addEventListener('click', () => {
    if (unappliedType) {
      location.search = example(current.key);
      return;
    }
    form.reset();
    subpatterns?.restore();
    waveSamples = [...savedWave];
    renderWave();
    if (waveStatus) waveStatus.textContent = '';
    if (ugeNote) audition.showNoiseBase(ugeNote.value);
    for (const row of form.querySelectorAll('[data-macro]')) updateMacro(row);
    showDraft(false);
    message.textContent = 'Example changes reverted';
  });
  instant.addEventListener('change', () => {
    if (instant.checked && !apply.disabled) apply.click();
  });
  for (const button of document.querySelectorAll('[data-demo]')) {
    button.addEventListener('click', () => { message.textContent = button.dataset.demo; });
  }
}

export default {
  slug: '11-instrument-page',
  title: 'Desktop Mockup 11 - Instrument Editor',
  widths: ['1024', '1280', '1920'],
  variants: [
    { suffix: 'wave', query: { instrument: 'bass', panel: 'waveform' }, widths: ['1280'] },
    { suffix: 'noise', query: { instrument: 'drums' }, widths: ['1280'] },
    { suffix: 'hardware', query: { instrument: 'lead', panel: 'hardware' }, widths: ['1280'] },
    { suffix: 'subpattern', query: { instrument: 'drums', panel: 'subpattern' }, widths: ['1280'] },
    { suffix: 'dmc', query: { instrument: 'snare' }, widths: ['1280'] },
  ],
  style: `
  .instrument-demo .app { block-size: 100vh; grid-template-rows: auto minmax(0, 1fr) auto; font: var(--bb-font-body); }
  .instrument-workspace { display: grid; grid-template-columns: minmax(148px, 196px) minmax(0, 1fr); min-width: 0; min-height: 0; }
  .instrument-sections { display: flex; flex-direction: column; gap: var(--bb-space-1); overflow: auto; padding: var(--bb-space-4); border-inline-end: 1px solid var(--edge); background: var(--panel); }
  .section-tab { padding: var(--bb-space-2) var(--bb-space-3); border: 1px solid transparent; border-radius: var(--bb-radius-md); background: none; color: var(--muted); font: var(--bb-font-body-strong); text-align: start; cursor: pointer; }
  .section-tab:hover { color: var(--text); }
  .section-tab.on { border-color: var(--accent); background: var(--bb-color-surface-accent-subtle); color: var(--text); }
  .instrument-examples { display: grid; gap: var(--bb-space-1); margin-block-start: auto; padding-block-start: var(--bb-space-4); color: var(--muted); font: var(--bb-font-caption); }
  .instrument-examples a { color: var(--bb-color-text-link); min-block-size: 20px; }
  .instrument-examples a[aria-current] { font-weight: 700; }
  .instrument-editor { min-width: 0; min-height: 0; display: flex; flex-direction: column; }
  .read-only-banner { display: flex; flex-wrap: wrap; align-items: center; gap: var(--bb-space-3); margin: var(--bb-space-4) var(--bb-space-8) 0; padding: var(--bb-space-3) var(--bb-space-4); border: 1px solid var(--edge); border-radius: var(--bb-radius-md); background: var(--panel-2); }
  #instrument-form { min-block-size: 0; overflow: auto; flex: 1; padding: var(--bb-space-5) var(--bb-space-8); }
  .instrument-fields { border: 0; margin: 0; min-width: 0; padding: 0; }
  .instrument-panel { display: grid; align-content: start; gap: var(--bb-space-5); }
  .instrument-panel[hidden] { display: none; }
  .panel-heading { margin: 0; font: var(--bb-font-subheading); }
  .instrument-panel h3 { margin: 0; color: var(--muted); font: var(--bb-font-caption); text-transform: uppercase; letter-spacing: 0.04em; }
  .instrument-identity { display: flex; flex-wrap: wrap; gap: var(--bb-space-5); max-inline-size: 720px; }
  .instrument-identity .editor-field { flex: 1 1 220px; max-inline-size: 320px; }
  .editor-field { display: grid; gap: var(--bb-space-2); font: var(--bb-font-body-strong); }
  .props-group { display: grid; gap: var(--bb-space-3); }
  .editor-section { display: grid; gap: var(--bb-space-4); padding: var(--bb-space-5); border: 1px solid var(--edge); border-radius: var(--bb-radius-lg); background: var(--panel); }
  .editor-section p, .section-note { margin: 0; color: var(--muted); }
  .parameter-wide { flex-basis: 100%; max-inline-size: none; }
  .parameter-check { align-self: end; min-block-size: 32px; }
  .subpattern-section { display: block; }
  .subpattern-section summary { cursor: pointer; min-block-size: 24px; }
  .subpattern-section summary span { margin-inline-start: var(--bb-space-4); font: var(--bb-font-mono); color: var(--muted); }
  .subpattern-body { display: grid; gap: var(--bb-space-3); padding-block-start: var(--bb-space-3); }
  .subpattern-body [data-attach-subpattern] { inline-size: auto; }
  .subpattern-rows, .macro-fields { display: grid; gap: var(--bb-space-3); }
  .subpattern-row, .subpattern-values { display: flex; flex-wrap: wrap; align-items: flex-end; gap: var(--bb-space-2) var(--bb-space-3); min-inline-size: 0; margin: 0; }
  .subpattern-row { padding: var(--bb-space-2) var(--bb-space-3); border: 1px solid var(--edge); border-radius: var(--bb-radius-md); }
  .subpattern-row legend { padding-inline: var(--bb-space-2); color: var(--muted); font: var(--bb-font-caption); }
  .subpattern-values, .macro-fields { min-inline-size: 0; padding: 0; margin: 0; border: 0; }
  .subpattern-values label:not(.check-line) { display: grid; gap: var(--bb-space-1); font: var(--bb-font-caption); }
  .subpattern-values .control-input { inline-size: 64px; padding-inline: var(--bb-space-2); }
  .subpattern-values:disabled { opacity: .7; }
  .sample-bars { display: flex; gap: var(--bb-space-2); align-items: end; block-size: 72px; padding: var(--bb-space-3); border-radius: var(--bb-radius-md); background: var(--bb-color-surface-sunken); border: 1px solid var(--edge); }
  .sample-bars i { flex: 1; background: var(--accent); }
  .wave-editor { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--bb-space-2) var(--bb-space-3); }
  .wave-levels { display: flex; flex-direction: column; justify-content: space-between; align-items: end; color: var(--muted); font: var(--bb-font-mono); }
  .wave-track {
    display: grid; grid-template-columns: repeat(32, minmax(0, 1fr)); block-size: 120px;
    border: 1px solid var(--edge); border-radius: var(--bb-radius-md); overflow: hidden;
    background: var(--bb-color-surface-sunken); cursor: crosshair; touch-action: none; user-select: none;
  }
  .wave-column { display: flex; flex-direction: column; justify-content: end; border-inline-end: 1px solid var(--bb-color-border-subtle); }
  .wave-column:last-child { border: 0; }
  .wave-column i { display: block; background: var(--accent); }
  .wave-column:hover, .wave-column.active { background: var(--bb-color-surface-accent-subtle); box-shadow: inset 0 0 0 1px var(--bb-color-focus-ring); }
  .wave-footer { grid-column: 2; display: flex; flex-wrap: wrap; justify-content: space-between; gap: var(--bb-space-2); color: var(--muted); font: var(--bb-font-caption); }
  .wave-footer [data-wave-status] { color: var(--text); font: var(--bb-font-mono); }
  .wave-presets { flex-wrap: wrap; }
  .wave-hex { max-inline-size: 360px; }
  .wave-hex .control-input { font: var(--bb-font-mono); }
  .macro-row { background: var(--panel-2); border: 1px solid var(--edge); border-radius: var(--bb-radius-md); }
  .macro-row summary { display: flex; align-items: center; justify-content: space-between; gap: var(--bb-space-3); padding: var(--bb-space-3) var(--bb-space-4); cursor: pointer; min-height: 32px; }
  .macro-row summary::before { content: '▸'; }
  .macro-row[open] summary::before { content: '▾'; }
  .macro-row summary > :first-child { margin-inline-end: auto; }
  .macro-row summary code { color: var(--muted); font: var(--bb-font-mono); }
  .macro-row[data-macro] summary { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: var(--bb-space-2) var(--bb-space-3); }
  .macro-title { overflow-wrap: anywhere; }
  .macro-status { color: var(--muted); font: var(--bb-font-caption); text-align: end; }
  .macro-preview { grid-column: 2 / -1; display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: stretch; gap: var(--bb-space-3); min-height: 40px; }
  .macro-scale { display: flex; flex-direction: column; justify-content: space-between; align-items: end; min-inline-size: 3ch; color: var(--muted); font: var(--bb-font-caption); }
  .macro-preview svg { display: block; width: 100%; height: 40px; border-radius: var(--bb-radius-sm); background: var(--bb-color-surface-sunken); }
  .macro-zero, .macro-shape { vector-effect: non-scaling-stroke; fill: none; }
  .macro-zero { stroke: var(--muted); stroke-dasharray: 3 3; }
  .macro-shape { stroke: var(--accent); stroke-width: 2px; stroke-linecap: round; }
  .macro-description { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  @media (forced-colors: active) {
    .macro-zero { stroke: GrayText; }
    .macro-shape { stroke: CanvasText; }
    .wave-column i { background: CanvasText; }
    .wave-column.active { outline: 1px solid Highlight; outline-offset: -1px; }
  }
  .macro-body { padding: var(--bb-space-4); }
  .macro-values { display: grid; grid-template-columns: repeat(auto-fit, minmax(62px, 1fr)); gap: var(--bb-space-3); }
  .macro-values label { display: grid; gap: var(--bb-space-2); font: var(--bb-font-caption); }
  .check-line { display: inline-flex; gap: var(--bb-space-2); align-items: center; min-block-size: 28px; }
  .instrument-audition {
    flex-shrink: 0; display: grid; gap: var(--bb-space-3);
    padding: var(--bb-space-4) var(--bb-space-8);
    border-top: 1px solid var(--edge); background: var(--panel);
  }
  .audition-heading { display: flex; flex-wrap: wrap; justify-content: space-between; gap: var(--bb-space-3) var(--bb-space-5); }
  .audition-hint, .audition-feedback, .audition-midi [role="status"] { color: var(--muted); font: var(--bb-font-caption); }
  .audition-feedback { display: flex; flex-wrap: wrap; gap: var(--bb-space-2) var(--bb-space-4); justify-content: space-between; }
  .octave-stepper { display: flex; gap: var(--bb-space-2); align-items: center; }
  .octave-stepper output { min-inline-size: 8ch; text-align: center; font: var(--bb-font-mono); }
  .audition-midi { font: var(--bb-font-body-sm); }
  .audition-midi select { inline-size: auto; max-inline-size: 100%; }
  .audition-piano {
    --piano-natural: var(--bb-color-text-primary);
    --piano-sharp: var(--bb-color-surface-sunken);
    position: relative; display: flex; overflow-x: auto;
    border: 1px solid var(--edge); border-radius: var(--bb-radius-md);
  }
  [data-theme="light"] .audition-piano {
    --piano-natural: var(--bb-color-surface-sunken);
    --piano-sharp: var(--bb-color-text-primary);
  }
  .piano-octave { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); flex: 1 0 245px; padding-block-start: 3px; background: var(--panel-3); }
  .piano-octave.mapped { background: var(--accent); }
  .piano-slot { position: relative; min-inline-size: 0; }
  .piano-key {
    display: flex; align-items: center; justify-content: flex-end; flex-direction: column;
    gap: var(--bb-space-1); padding: var(--bb-space-2); cursor: pointer;
    border: 1px solid var(--piano-sharp); font: var(--bb-font-mono);
  }
  .piano-natural { inline-size: 100%; block-size: 56px; background: var(--piano-natural); color: var(--piano-sharp); }
  .piano-sharp {
    position: absolute; z-index: 1; inset-block-start: 0; inset-inline-end: -12px;
    inline-size: 24px; block-size: 32px; border-radius: 0 0 var(--bb-radius-sm) var(--bb-radius-sm);
    background: var(--piano-sharp); color: var(--piano-natural);
  }
  .piano-key kbd { visibility: hidden; font: inherit; }
  .piano-octave.mapped kbd { visibility: visible; }
  .piano-key.active, .audition-pads .active { background: var(--bb-color-accent-strong); color: var(--bb-color-text-on-accent); }
  #root .piano-key:focus-visible { position: relative; z-index: 2; outline-offset: -2px; }
  #root .piano-sharp:focus-visible { position: absolute; }
  .audition-pads { display: flex; flex-wrap: wrap; gap: var(--bb-space-4); align-items: center; }
  .audition-trigger { min-block-size: 44px; font: var(--bb-font-body-strong); }
  .audition-trigger kbd, .noise-clock { font: var(--bb-font-caption); }
  .noise-clock { display: grid; gap: var(--bb-space-2); }
  .noise-clock [data-current-clock] { border-color: var(--accent); }
  .instrument-commit { flex-shrink: 0; display: flex; align-items: center; flex-wrap: wrap; gap: var(--bb-space-4); padding: var(--bb-space-5) var(--bb-space-8); border-top: 1px solid var(--edge); background: var(--panel-2); }
  .instrument-commit #draft-state { margin-inline-end: auto; color: var(--muted); }
  @media (max-width: 1099px) {
    .instrument-workspace { grid-template-columns: minmax(120px, 148px) minmax(0, 1fr); }
    .instrument-sections { padding: var(--bb-space-3); }
    #instrument-form, .instrument-audition, .instrument-commit { padding-inline: var(--bb-space-5); }
    .read-only-banner { margin-inline: var(--bb-space-5); }
    .macro-row[data-macro] summary { padding-block: var(--bb-space-2); }
    .macro-preview { min-height: 36px; }
    .macro-preview svg { height: 36px; }
    .macro-scale { line-height: 1; }
  }
  `,
  script: `${instrumentAudition.toString()}\n${instrumentSubpatterns.toString()}\n(${renderInstrument.toString()})();\n`,
};
