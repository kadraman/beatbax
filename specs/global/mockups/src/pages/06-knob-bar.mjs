// The file name stays stable for existing spec links; Desktop uses a parameter bar.
function renderParameters() {
  const pageLabels = { NOTE: 'Note', VIB: 'Vibrato', ARP: 'Arpeggio', BEND: 'Bend', SOUND: 'Sound', SWEEP: 'Sweep', PATTERN: 'Pattern' };
  const pageTabs = (active, pages) => `<div class="parameter-pages" aria-label="Illustrated parameter pages">
    ${pages.map((page) => `<span class="parameter-tab${active === page ? ' on' : ''}">${pageLabels[page]}</span>`).join('')}
  </div>`;
  const notePages = ['NOTE', 'VIB', 'ARP', 'BEND'];
  const target = (name, detail) => `<p class="parameter-target">Writes to <b>${name}</b> · ${detail}</p>`;
  const example = (id, title, channel, selection, active, pages, caption, controls, extra = '') => `
    <section class="parameter-example ${channel}" aria-labelledby="${id}">
      <header><h2 id="${id}">${title}</h2><div class="example-selection">${selection}</div></header>
      <div class="parameter-bar">
        ${pageTabs(active, pages)}
        ${caption}
        <div class="parameters">${controls}</div>
        ${extra}
      </div>
    </section>`;
  const sound = BB.parameter('Duty', { value: '50', choices: [['12.5', '12.5%'], ['12', '12%'], ['25', '25%'], ['50', '50%'], ['75', '75%']] })
    + BB.parameter('Initial volume', { value: 12, min: 0, max: 15, slider: true })
    + BB.parameter('Envelope direction', { value: 'down', choices: [['down', 'Down'], ['up', 'Up'], ['flat', 'Flat']] })
    + BB.parameter('Envelope period', { value: 3, min: 0, max: 7 });
  const sweep = BB.parameter('Sweep time', { value: 3, min: 0, max: 7 })
    + BB.parameter('Sweep direction', { value: 'up', choices: [['up', 'Up'], ['down', 'Down']] })
    + BB.parameter('Sweep shift', { value: 2, min: 0, max: 7 });
  document.getElementById('root').innerHTML = `
    <main class="parameter-sheet">
      <header class="sheet-head">
        <span class="sheet-label">BEATBAX DESKTOP · CONTROL REFERENCE</span>
        <h1>Contextual parameter bar</h1>
        <p>Controls follow the selection. Use a slider and exact value for ranges, a number field for whole steps, and a selector for named choices.</p>
      </header>
      <div class="example-grid">
        ${example('pulse-note', 'Pulse note', 'ch1', 'Pattern <code>lead_a</code> · step 7 · <b>G5</b>', 'NOTE', notePages,
          target('this note', 'step 7 after choosing an edit scope'),
          BB.noteParameters({ pitch: 'G5', length: 3 }))}
          ${example('linked-pattern', 'First edit to a linked pattern', 'ch1', 'Pattern <code>lead_a</code> · linked ×4', 'NOTE', notePages,
          target('this occurrence', 'choose before the first edit'),
          BB.noteParameters({ pitch: 'G5', length: 3 }), `
            <div class="example-message">
              <b>This pattern is shared by 4 blocks</b>
              <p>Choose whether this edit changes one block or the shared pattern before editing.</p>
              <div class="control-row">
                <button type="button" class="control-button" data-choice>Make unique for this block</button>
                <button type="button" class="control-button" data-choice>Edit all 4 uses</button>
                <button type="button" class="control-button" data-choice>Cancel</button>
              </div><p class="example-result" role="status" hidden></p>
            </div>`)}
        ${example('shared-effect', 'Shared vibrato', 'ch1', 'Pattern <code>lead_a</code> · <code>&lt;wobble&gt;</code>', 'VIB', notePages,
          target('effect wobble', 'used by 6 notes'),
          BB.vibratoParameters(4, 5), `
            <div class="example-message"><b>Choose which notes to update</b>
              <p>A change to the shared effect can update all 6 notes or create a change for this note only.</p>
              <div class="control-row">
                <button type="button" class="control-button" data-choice>This note only</button>
                <button type="button" class="control-button" data-choice>All 6 uses</button>
                <button type="button" class="control-button" data-choice>Cancel</button>
              </div><p class="example-result" role="status" hidden></p>
            </div>`)}
        ${example('instrument-sound', 'Instrument sound', 'ch1', '<code>lead</code> · Pulse 1 · Draft', 'SOUND', ['SOUND', 'SWEEP'],
          target('instrument lead', 'changes affect every note that uses it after Apply'),
          sound, '<p class="example-note">The Instrument page owns sound and sweep settings.</p>')}
        ${example('instrument-sweep', 'Instrument sweep', 'ch1', '<code>lead</code> · Pulse 1 · Draft', 'SWEEP', ['SOUND', 'SWEEP'],
          target('instrument lead', 'hardware frequency sweep'),
          sweep)}
        ${example('noise-note', 'Noise note', 'ch4', 'Pattern <code>drum_fill</code> · step 1', 'NOTE', ['NOTE'],
          target('this hit', 'noise has no pitch control here'),
          BB.noteParameters({ length: 1, noise: true }))}
        ${example('pattern-parameters', 'Pattern selection', 'ch3', 'Pattern <code>bass_a</code>', 'PATTERN', ['PATTERN'],
          target('pattern bass_a', '32 steps'),
          BB.parameter('Length', { value: 32, min: 1, max: 64 })
          + BB.parameter('Instrument', { value: 'bass', choices: ['bass', 'lead', 'harm'] }))}
      </div>
      <p class="parameter-help"><b>Keyboard:</b> Tab to a control. Sliders support arrows, Page Up/Down, Home/End and direct value entry. One committed adjustment is one undo in Desktop.</p>
    </main>
    ${BB.caption('06 Contextual parameter bar · Desktop', ['Controls are operable examples; they do not edit a song.'])}`;
  for (const button of document.querySelectorAll('[data-choice]')) {
    button.addEventListener('click', () => {
      const result = button.closest('.example-message').querySelector('.example-result');
      result.hidden = false;
      result.textContent = `Selected: ${button.textContent}`;
    });
  }
}

export default {
  slug: '06-knob-bar',
  title: 'Desktop Mockup 06 - Contextual Parameter Bar',
  widths: ['1024', '1280', '1920'],
  style: `
  .parameter-sheet { display: grid; gap: var(--bb-space-6); padding: var(--bb-space-8); font: var(--bb-font-body); }
  .sheet-head { border-bottom: 1px solid var(--edge); padding-bottom: var(--bb-space-6); }
  .sheet-head h1 { margin: var(--bb-space-3) 0 0; font: var(--bb-font-heading); }
  .sheet-head p, .example-note, .parameter-help { margin: var(--bb-space-3) 0 0; color: var(--muted); }
  .sheet-label { color: var(--muted); font: var(--bb-font-caption); letter-spacing: .04em; }
  .example-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 530px), 1fr)); gap: var(--bb-space-5); align-items: start; }
  .parameter-example { min-width: 0; border: 1px solid var(--edge); border-inline-start: 4px solid var(--ch); border-radius: var(--bb-radius-lg); padding: var(--bb-space-5); background: var(--panel); }
  .parameter-example h2 { font: var(--bb-font-subheading); margin: 0; }
  .example-selection { color: var(--muted); margin: var(--bb-space-2) 0 var(--bb-space-5); }
  .example-message { margin-top: var(--bb-space-5); padding-top: var(--bb-space-4); border-top: 1px solid var(--edge); }
  .example-message p { margin: var(--bb-space-2) 0 var(--bb-space-3); }
  @media (max-width: 1099px) {
    .parameter-sheet { padding: var(--bb-space-5); }
    .example-grid { grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); }
  }
  `,
  script: `(${renderParameters.toString()})();\n`,
};
