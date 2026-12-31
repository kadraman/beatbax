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

// Visual Instrument examples. The controls edit example data, never a .bax file.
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
  const readOnly = Boolean(current.imported);
  const uses = current.uses ? `Used ×${current.uses}` : 'Unused';
  function example(key) {
    const next = new URLSearchParams(query);
    next.set('instrument', key);
    next.delete('type');
    next.delete('panel');
    return '?' + next.toString();
  }
  const choice = (label, value, choices) => BB.parameter(label, { value, choices });
  const step = (label, value, min, max) => BB.parameter(label, { value, min, max });
  const level = (value) => BB.parameter('Initial volume', { value, min: 0, max: 15, slider: true });
  const duty = [['12.5', '12.5%'], ['12', '12%'], ['25', '25%'], ['50', '50%'], ['75', '75%']];
  const directions = [['down', 'Down'], ['up', 'Up'], ['flat', 'Flat']];
  const bitWidths = [['7', '7-bit'], ['15', '15-bit']];
  const ugeNotes = ['C-', 'C#', 'D-', 'D#', 'E-', 'F-', 'F#', 'G-', 'G#', 'A-', 'A#', 'B-'];
  const ugeBaseNotes = Array.from({ length: 73 }, (_, index) => `${ugeNotes[index % 12]}${3 + Math.floor(index / 12)}`);
  const subpatterns = isNes ? null : instrumentSubpatterns(current, instruments, query.get('panel') === 'subpattern');
  const envelope = (first, initialVolume) =>
    first + level(initialVolume) + choice('Envelope direction', 'down', directions) + step('Envelope period', 2, 0, 7);
  const sound = isPulse ? envelope(choice('Duty', '50', duty), 12)
    : type === 'noise' ? envelope(choice('Noise width', '7', bitWidths), 12)
    : type === 'wave' ? choice('Wave volume', '100', ['0', '25', '50', '100'].map((value) => [value, `${value}%`]))
    : step('DMC rate', 15, 0, 15) + choice('DMC loop', 'off', [['off', 'Off'], ['on', 'On']])
      + step('Initial DAC level', 64, 0, 127);
  const sweep = step('Sweep time', 3, 0, 7) + choice('Sweep direction', 'up', directions.slice(0, 2))
    + step('Sweep shift', 2, 0, 7);

  const amplitudeBars = (values, max) => `<div class="sample-bars" aria-hidden="true">${
    values.map((value) => `<i style="height:${value * 100 / max}%"></i>`).join('')
  }</div>`;
  const waveMax = 15;
  const samples = Array.from({ length: 32 }, (_, index) =>
    Math.round(waveMax / 2 * (1 + Math.sin(index * Math.PI / 16))));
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
  const secondary = type === 'dmc' ? `
    <section class="editor-section"><h2>DMC sample</h2>
      <label class="editor-field">Sample reference <input class="control-input" value="@nes/snare_tight"></label>
      <div class="control-row"><button type="button" class="control-button" data-demo="Desktop opens the system file picker.">Browse…</button>
        <button type="button" class="control-button" data-demo="Desktop resolves the selected sample and reports its availability.">Check sample</button></div>
      <p class="section-note">Initial DAC level is for export; BeatBax playback starts at 64.</p>
    </section>` : `
    <section class="editor-section"><h2>Software macros</h2><p>Open a preview to edit step values or looping.</p>
      <p data-macro-lock hidden><b>Locked:</b> the attached subpattern takes precedence over software macros.</p>
      <fieldset class="macro-fields" aria-label="Software macro controls">
        ${macro('Volume', 'vol_env', [15, 12, 9, 6, 4], 0, 15)}
        ${isPulse ? macro('Duty', 'duty_env', [2, 2, 1, 1], 0, 3) : ''}
        ${macro('Arpeggio', 'arp_env', [0, 4, 7], -24, 24)}
        ${macro('Pitch', 'pitch_env', [0, -2, -4], -24, 24)}
      </fieldset>
    </section>`;
  const detail = type === 'wave' ? `
    <section class="editor-section"><h2>Waveform</h2>
      <p>Click a sample to set its level, or drag across the waveform to draw. Use the sample fields for exact values.</p>
      <div class="wave-editor" aria-hidden="true">
        <span class="wave-levels"><span>${waveMax}</span><span>0</span></span>
        <div class="wave-track" data-wave-track>
          ${samples.map((value) => `<span class="wave-column"><i style="height:${value * 100 / waveMax}%"></i></span>`).join('')}
        </div>
        <div class="wave-footer"><span>32 samples · levels 0–${waveMax}</span><span data-wave-status></span></div>
      </div>
      <details class="macro-row"><summary><span>Edit sample values</span></summary>
        <div class="macro-body macro-values" data-wave-values>${samples.map((value, index) =>
          `<label>${index + 1}${BB.valueField(`Wave sample ${index + 1}`, { value, min: 0, max: waveMax })}</label>`).join('')}</div>
      </details>
    </section>` : type === 'dmc' ? '' : `
    <section class="editor-section"><h2>Hardware envelope</h2>
      <p>Shape preview for the example settings. Edit initial volume, direction, and period in Sound controls.</p>
      ${amplitudeBars([12, 10, 8, 6, 4, 2, 1, 0], 15)}
    </section>`;
  const audition = instrumentAudition(type);
  const chip = isNes ? 'NES' : 'Game Boy';
  const channels = isNes ? ['Pulse 1', 'Pulse 2', 'Triangle', 'Noise', 'DMC'].map((name, index) => ({ id: index + 1, name })) : undefined;

  document.getElementById('root').innerHTML = `
    <div class="frame desktop-demo instrument-demo">
      <div class="app">
        ${BB.topbar('Instrument', { chip, channels })}
        <main class="instrument-workspace">
          <aside class="instrument-picker" aria-label="Instruments in this song">
            <header class="control-row"><h2>Instruments</h2>
              <details class="new-instrument">
                <summary class="control-button">+ New</summary>
                <div><b>New instrument</b><p>Start from a blank chip type, a preset, or a copy. Preview the candidate before creating it.</p></div>
              </details>
            </header>
            <nav aria-label="Instrument examples">
              ${list.map((item) => `<a class="instrument-item${item.channel ? ` ch${item.channel}` : ''}" href="${example(item.key)}"${item === current ? ' aria-current="page"' : ''}>
                <div><b>${item.key}</b><span>${types[item.type]}${item.imported ? ' · Imported' : ''}</span></div>
                <small>${item.uses ? `Used ×${item.uses}` : 'Unused'}</small>
              </a>`).join('')}
            </nav>
            <div class="instrument-examples"><span>Other examples</span>
              ${isNes ? `<a href="${example('lead')}">Game Boy instruments</a>` : `<a href="${example('snare')}">NES · DMC sample</a>`}
            </div>
          </aside>
          <section class="instrument-editor" aria-labelledby="instrument-title">
            <header class="instrument-head">
              <div><h1 id="instrument-title">Instrument editor</h1><p>${chip} · ${uses}${readOnly ? ' · Imported' : ''}</p></div>
            </header>
            ${readOnly ? '<p class="read-only-note"><b>Imported instrument · read-only.</b> Create a local copy in Desktop to edit these settings.</p>' : ''}
            <form id="instrument-form">
              <fieldset class="instrument-fields"${readOnly ? ' disabled' : ''}>
                <div class="instrument-identity">
                  <label class="editor-field">Instrument name <input class="control-input" name="instrument-name" value="${current.key}"></label>
                  <label class="editor-field">Instrument type
                    ${BB.select('Instrument type', type, allowedTypes.map((key) => [key, types[key]]))}
                  </label>
                  ${isNes ? '' : `<label class="editor-field">GM program ${BB.valueField('GM program', { value: 81, min: 0, max: 127 })}</label>`}
                  ${type === 'noise' ? `<label class="editor-field">UGE base note ${BB.select('UGE base note', 'C-6', ugeBaseNotes)}</label>` : ''}
                </div>
                ${subpatterns?.html ?? ''}
                <div class="instrument-content">
                  <div class="instrument-primary">
                    <section class="parameter-bar" aria-labelledby="sound-controls">
                      <div class="parameter-pages">
                        <h2 id="sound-controls">Sound controls</h2>
                        ${hasSweep ? `<button type="button" class="control-button" data-sound-page="sound" aria-pressed="true">Sound</button>
                           <button type="button" class="control-button" data-sound-page="sweep" aria-pressed="false">Sweep</button>` : ''}
                      </div>
                      <p class="parameter-target">${readOnly ? 'Viewing' : 'Writes to'} <b>instrument <span id="target-name">${current.key}</span></b> · ${uses}</p>
                      <div class="parameters" id="sound-parameters">${sound}</div>
                      ${hasSweep ? `<div class="parameters" id="sweep-parameters" hidden>${sweep}</div>` : ''}
                    </section>
                    ${detail}
                  </div>
                  <div class="instrument-secondary">${secondary}</div>
                </div>
              </fieldset>
            </form>
            ${audition.html}
            <footer class="instrument-commit">
              <label class="check-line"><input type="checkbox" id="instant-apply"${readOnly ? ' disabled' : ''}> Apply instrument changes as you edit</label>
              <span id="draft-state" role="status">${readOnly ? 'Read-only' : requestedType ? 'Unapplied type change' : 'No unapplied changes'}</span>
              <div class="control-row">
                <button type="button" class="control-button" id="revert-instrument"${requestedType && !readOnly ? '' : ' disabled'}>Revert</button>
                <button type="button" class="control-button primary" id="apply-instrument"${requestedType && !readOnly ? '' : ' disabled'}>Apply</button>
              </div>
            </footer>
          </section>
        </main>
        <footer class="mock-status" role="status"><span id="instrument-message">Instrument settings · ${chip}</span><span>Illustrative song</span></footer>
      </div>
    </div>
    ${BB.caption('11 Instrument page · Desktop', [
      'Spec 128 decision (2026-12-31): the Desktop page keeps its section-tab nav — this mockup’s single scrolling form is the vocabulary/styling reference, not a structural mandate (SC-001 amended).',
      'Select an instrument to see its chip-specific hardware and preview controls.',
      'Sliders, editable values and discrete choices follow the selected instrument type.',
      'Software macro previews follow the step values. Signed offsets are shown above and below zero.',
      'Game Boy subpatterns are edited as tick rows. Attaching one locks software macros; Noise keeps its UGE base note separate from audition.',
      'Audition demonstrates computer-key interaction and MIDI controls. This mockup does not play audio, connect to hardware, or write a song.',
    ])}`;

  audition.bind();
  const form = document.getElementById('instrument-form');
  const message = document.getElementById('instrument-message');
  const apply = document.getElementById('apply-instrument');
  const revert = document.getElementById('revert-instrument');
  const instant = document.getElementById('instant-apply');
  const draft = document.getElementById('draft-state');
  const name = form.elements.namedItem('instrument-name');
  const ugeNote = form.querySelector('[aria-label="UGE base note"]');
  const waveTrack = form.querySelector('[data-wave-track]');
  const waveStatus = form.querySelector('[data-wave-status]');
  const waveInputs = [...form.querySelectorAll('[data-wave-values] input')];
  const waveColumns = waveTrack ? [...waveTrack.querySelectorAll('.wave-column')] : [];
  const validWaveValue = (input) => input.validity.valid && Number.isFinite(input.valueAsNumber);
  let unappliedType = type !== current.type;
  function updateWave() {
    waveInputs.forEach((input, index) => {
      if (validWaveValue(input)) {
        waveColumns[index].firstElementChild.style.height = `${input.valueAsNumber * 100 / waveMax}%`;
      }
    });
  }

  function showWaveSample(index) {
    const input = waveInputs[index];
    if (!validWaveValue(input)) return;
    waveTrack.querySelector('.active')?.classList.remove('active');
    waveColumns[index].classList.add('active');
    waveStatus.textContent = `Sample ${index + 1} · level ${input.value}`;
  }

  function rememberEdit() {
    for (const input of waveInputs) input.defaultValue = input.value;
    if (ugeNote) {
      const selectedNote = ugeNote.value;
      for (const option of ugeNote.options) option.defaultSelected = option.value === selectedNote;
    }
    subpatterns?.remember();
  }

  if (waveTrack && !readOnly) {
    let stroke;
    function drawSample(event) {
      const { left, top, width, height } = waveTrack.getBoundingClientRect();
      const index = Math.max(0, Math.min(samples.length - 1, Math.floor((event.clientX - left) / width * samples.length)));
      const level = Math.max(0, Math.min(waveMax, Math.round((1 - (event.clientY - top) / height) * waveMax)));
      const previous = stroke.sample ?? { index, level };
      const distance = index - previous.index;
      let changed = false;
      for (let i = Math.min(previous.index, index); i <= Math.max(previous.index, index); i++) {
        const next = distance ? Math.round(previous.level + (level - previous.level) * (i - previous.index) / distance) : level;
        if (waveInputs[i].valueAsNumber !== next) {
          waveInputs[i].value = next;
          changed = true;
        }
      }
      stroke.sample = { index, level };
      if (changed) waveInputs[index].dispatchEvent(new Event('input', { bubbles: true }));
      else showWaveSample(index);
    }
    waveTrack.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || stroke) return;
      event.preventDefault();
      stroke = { pointerId: event.pointerId };
      waveTrack.setPointerCapture(event.pointerId);
      drawSample(event);
    });
    waveTrack.addEventListener('pointermove', (event) => {
      if (stroke?.pointerId === event.pointerId) drawSample(event);
    });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      waveTrack.addEventListener(end, (event) => {
        if (stroke?.pointerId === event.pointerId) stroke = undefined;
      });
    }
  }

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
  function showDraft(dirty) {
    apply.disabled = revert.disabled = !dirty;
    draft.textContent = dirty ? 'Unapplied changes' : 'No unapplied changes';
    document.getElementById('target-name').textContent = name.value || current.key;
  }
  function updateDraftState() {
    if (!instant.checked || !form.checkValidity() || !waveInputs.every(validWaveValue)) {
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
    if (subpatterns && !subpatterns.edit(event.target)) return;
    if (event.target === ugeNote) audition.showNoiseBase(ugeNote.value);
    const macroRow = event.target.closest('[data-macro]');
    if (macroRow) updateMacro(macroRow);
    const waveIndex = waveInputs.indexOf(event.target);
    if (waveIndex >= 0) {
      updateWave();
      showWaveSample(waveIndex);
    }
    updateDraftState();
  });
  apply.addEventListener('click', () => {
    const invalidSubpattern = form.querySelector('.subpattern-section :invalid');
    if (invalidSubpattern) invalidSubpattern.closest('details').open = true;
    if (!form.reportValidity() || !waveInputs.every(validWaveValue)) return;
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
    if (ugeNote) audition.showNoiseBase(ugeNote.value);
    updateWave();
    if (waveTrack) {
      waveTrack.querySelector('.active')?.classList.remove('active');
      waveStatus.textContent = '';
    }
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
  for (const button of document.querySelectorAll('[data-sound-page]')) {
    button.addEventListener('click', () => {
      const soundPage = button.dataset.soundPage === 'sound';
      document.getElementById('sound-parameters').hidden = !soundPage;
      document.getElementById('sweep-parameters').hidden = soundPage;
      for (const page of document.querySelectorAll('[data-sound-page]')) page.setAttribute('aria-pressed', page === button);
    });
  }
}

export default {
  slug: '11-instrument-page',
  title: 'Desktop Mockup 11 - Instrument Editor',
  widths: ['1024', '1280', '1920'],
  variants: [
    { suffix: 'wave', query: { instrument: 'bass' }, widths: ['1280'] },
    { suffix: 'noise', query: { instrument: 'drums' }, widths: ['1280'] },
    { suffix: 'subpattern', query: { instrument: 'drums', panel: 'subpattern' }, widths: ['1280'] },
    { suffix: 'dmc', query: { instrument: 'snare' }, widths: ['1280'] },
  ],
  style: `
  .instrument-demo .app { block-size: 100vh; grid-template-rows: auto minmax(0, 1fr) auto; font: var(--bb-font-body); }
  .instrument-workspace { display: grid; grid-template-columns: clamp(156px, 23%, 290px) minmax(0, 1fr); min-width: 0; min-height: 0; }
  .instrument-picker { overflow: auto; padding: var(--bb-space-5); border-inline-end: 1px solid var(--edge); background: var(--panel); }
  .instrument-picker header { justify-content: space-between; margin-bottom: var(--bb-space-5); }
  .instrument-picker nav { display: grid; gap: var(--bb-space-2); }
  .instrument-picker h2, .instrument-editor h2 { margin: 0; font: var(--bb-font-subheading); }
  .instrument-item { display: flex; align-items: center; justify-content: space-between; gap: var(--bb-space-4); min-height: 48px; padding: var(--bb-space-3) var(--bb-space-4); border: 1px solid transparent; border-inline-start: 4px solid var(--ch, var(--edge)); border-radius: var(--bb-radius-md); background: var(--panel-2); color: var(--text); text-decoration: none; }
  .instrument-item[aria-current] { background: var(--bb-color-surface-accent-subtle); border-color: var(--accent); border-inline-start-color: var(--ch, var(--accent)); }
  .instrument-item b, .instrument-item div > span { display: block; overflow-wrap: anywhere; }
  .instrument-item div > span, .instrument-item small { color: var(--muted); font: var(--bb-font-caption); }
  .instrument-item small { flex-shrink: 0; }
  .new-instrument { position: relative; }
  .new-instrument summary, .editor-section summary { display: list-item; list-style-position: inside; }
  .new-instrument div { position: absolute; inset: calc(100% + 4px) 0 auto auto; z-index: 4; width: 184px; padding: var(--bb-space-5); color: var(--text); background: var(--menu-bg); border: 1px solid var(--edge); border-radius: var(--bb-radius-md); }
  .new-instrument p { margin-block-end: 0; }
  .instrument-examples { display: grid; gap: var(--bb-space-2); margin-top: var(--bb-space-6); color: var(--muted); }
  .instrument-examples a { color: var(--bb-color-text-link); min-block-size: 24px; }
  .instrument-editor { min-width: 0; min-height: 0; display: flex; flex-direction: column; }
  #instrument-form { min-block-size: 0; overflow: auto; flex: 1; padding-block-start: var(--bb-space-5); }
  .instrument-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--bb-space-4); padding: var(--bb-space-5) var(--bb-space-8); border-bottom: 1px solid var(--edge); background: var(--panel); }
  .instrument-head h1 { margin: 0; font: var(--bb-font-heading); }
  .instrument-head p, .editor-section p { color: var(--muted); margin: var(--bb-space-2) 0 0; }
  .instrument-fields { border: 0; margin: 0; min-width: 0; padding: 0 var(--bb-space-8) var(--bb-space-5); display: grid; gap: var(--bb-space-6); }
  .instrument-identity { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: var(--bb-space-5); max-width: 720px; }
  .editor-field { display: grid; gap: var(--bb-space-2); font: var(--bb-font-body-strong); }
  .instrument-content { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); align-items: start; gap: var(--bb-space-6); }
  .instrument-primary, .instrument-secondary { display: grid; gap: var(--bb-space-5); min-width: 0; }
  .editor-section { display: grid; gap: var(--bb-space-4); padding: var(--bb-space-5); border: 1px solid var(--edge); border-radius: var(--bb-radius-lg); background: var(--panel); }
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
  .read-only-note { margin: var(--bb-space-4) var(--bb-space-8) 0; padding: var(--bb-space-4); border: 1px solid var(--edge); border-radius: var(--bb-radius-md); background: var(--panel-2); }
  @media (max-width: 1099px) {
    .instrument-head, .instrument-audition, .instrument-commit { padding-inline: var(--bb-space-5); }
    .instrument-fields { padding-inline: var(--bb-space-5); }
    .instrument-content { grid-template-columns: repeat(auto-fit, minmax(min(100%, 312px), 1fr)); gap: var(--bb-space-5); }
    .macro-row[data-macro] summary { padding-block: var(--bb-space-2); }
    .macro-preview { min-height: 36px; }
    .macro-preview svg { height: 36px; }
    .macro-scale { line-height: 1; }
  }
  `,
  script: `${instrumentAudition.toString()}\n${instrumentSubpatterns.toString()}\n(${renderInstrument.toString()})();\n`,
};
