// Visual Mix examples: a chip with mixed runtime gain support, and Game Boy.
function renderMix() {
  const query = new URLSearchParams(location.search);
  const isGameBoy = query.get('chip') === 'gameboy';
  const channels = isGameBoy ? [
    { id: 1, name: 'Pulse 1', instrument: 'lead', level: -18, peak: -12 },
    { id: 2, name: 'Pulse 2', instrument: 'harm', level: -25, peak: -18, solo: true },
    { id: 3, name: 'Wave', instrument: 'bass', level: -16, peak: -10 },
    { id: 4, name: 'Noise', instrument: 'drums', level: -30, peak: -24, muted: true, analyserOff: true },
  ] : [
    { id: 1, name: 'Pulse 1', instrument: 'lead', gain: 82, level: -18, peak: -12 },
    { id: 2, name: 'Pulse 2', instrument: 'harm', gain: 64, level: -25, peak: -18, solo: query.get('view') === 'export' },
    { id: 3, name: 'Triangle', instrument: 'bass', level: -16, peak: -10 },
    { id: 4, name: 'Noise', instrument: 'drums', gain: 50, level: -30, peak: -24, muted: true, analyserOff: true },
    { id: 5, name: 'DMC', instrument: 'snare', level: -24, peak: -16 },
  ];
  const chip = isGameBoy ? 'Game Boy' : 'NES';
  const variants = (params) => {
    const next = new URLSearchParams(query);
    next.delete('view');
    next.delete('chip');
    for (const [key, value] of Object.entries(params)) next.set(key, value);
    return '?' + next.toString();
  };
  const units = (value) => `${value} dBFS`.replace('-', '−');
  const fader = (label, value) => BB.rangeValue(label, { min: 0, max: 100, value, unit: '%', vertical: true });
  const meter = (name, level, peak) => `<div class="mix-meter" role="meter" aria-label="${name} signal level"
    aria-valuemin="-60" aria-valuemax="0" aria-valuenow="${level}" aria-valuetext="${units(level)}">
    <span class="meter-fill" style="block-size:${(level + 60) * 100 / 60}%"></span>
    <span class="meter-peak" style="inset-block-end:${(peak + 60) * 100 / 60}%"></span>
  </div>`;
  const strip = (channel) => {
    const { id, name, instrument, gain, level, peak } = channel;
    return `<section class="mix-strip ch${id}" data-strip="${id}" aria-labelledby="channel-${id}-name">
      <header class="strip-head">
        <h3 id="channel-${id}-name"><span class="chnum">${id}</span>${name}</h3>
        <span class="strip-source">${instrument}</span>
        <span class="channel-state" data-channel-state="${id}"></span>
      </header>
      <div class="strip-level">
        <div class="strip-fader">
          <span class="strip-label">Volume</span>
          ${gain === undefined ? `<div class="locked-fader">
            <input type="range" aria-label="${name} volume unavailable" aria-orientation="vertical" disabled>
            <span>Locked</span>
          </div>` : fader(`${name} volume`, gain)}
        </div>
        <div class="strip-meter">
          <span class="strip-label">Level</span>
          ${meter(name, level, peak)}
          <span class="meter-reading">${units(level)}</span>
        </div>
      </div>
      ${BB.channelButtons(channel)}
      ${gain === undefined ? '<small class="strip-note">Runtime gain unavailable for this channel.</small>' : ''}
    </section>`;
  };
  const scopePaths = {
    'Pulse 1': 'M0 27H12V11H32V27H54V11H72V27H94V11H112V27H134V11H152V27H176',
    'Pulse 2': 'M0 27H17V11H37V27H62V11H82V27H107V11H127V27H152V11H172V27H176',
    Triangle: 'M0 19L14 5 42 33 70 5 98 33 126 5 154 33 176 11',
    Wave: 'M0 19Q12 0 24 19T48 19T72 19T96 19T120 19T144 19T168 19L176 19',
    Noise: 'M0 19L8 4 13 28 20 13 27 31 37 6 42 28 53 10 62 24 67 5 74 31 84 16 89 29 96 8 103 32 111 14 119 29 128 8 137 26 145 12 153 32 159 11 168 26 176 19',
    DMC: 'M0 19H8V8H18V27H28V13H38V31H48V8H58V26H68V13H78V22H88V15H98V22H108V17H118V20H128V18H138V20H148V19H176',
  };
  const wave = (channel) => {
    return `<section class="scope-cell ch${channel.id}">
      <div class="control-row"><span class="chnum">${channel.id}</span><b>${channel.name}</b>
        <button type="button" class="control-button" data-analyser="${channel.id}" aria-label="${channel.name} analyser" aria-pressed="${!channel.analyserOff}">Analyser ${channel.analyserOff ? 'off' : 'on'}</button>
      </div>
      <div class="scope-trace" data-trace="${channel.id}"${channel.analyserOff ? ' hidden' : ''} aria-hidden="true">
        <svg viewBox="0 0 176 38" preserveAspectRatio="none"><path d="${scopePaths[channel.name]}"/></svg>
      </div>
      <span class="scope-off" data-scope-off="${channel.id}"${channel.analyserOff ? '' : ' hidden'}>Analyser off</span>
    </section>`;
  };
  document.getElementById('root').innerHTML = `
    <div class="frame desktop-demo mix-demo">
      <div class="app">
        ${BB.topbar('Mix', { chip, channels })}
        <main class="mix-workspace">
          <header class="mix-header">
            <div><h1>Mix</h1><p>${chip} · ${channels.length} channels</p></div>
            <div class="control-row">
              <button type="button" class="control-button" data-channel-clear="mute">Unmute all</button>
              <button type="button" class="control-button" data-channel-clear="solo">Clear solo</button>
              <button type="button" class="control-button" id="reset-levels"${isGameBoy ? ' disabled' : ''}>Reset channel volumes</button>
              <button type="button" class="control-button primary" id="open-export">Export / mixdown…</button>
            </div>
          </header>
          <section class="song-volume-control" aria-labelledby="song-volume-title">
            <div class="song-volume-copy">
              <h2 id="song-volume-title">Song Volume <span class="tag">Saved with song</span></h2>
              <p>Authored song gain. This is separate from the live Master Output control below.</p>
            </div>
            <div class="song-volume-setting">
              <span class="strip-label">Song volume · 0 to 1</span>
              ${BB.rangeValue('Song volume', { min: 0, max: 1, value: 0.75, step: 0.01 })}
            </div>
          </section>
          <div class="mix-rack" aria-label="Channel and master faders">
            ${channels.map(strip).join('')}
            <section class="mix-strip master-strip" id="master-strip" aria-labelledby="master-name">
              <header class="strip-head"><h3 id="master-name">Master Output</h3>
                <span class="strip-source">Monitor output</span><span class="channel-state">All audible channels</span>
              </header>
              <div class="strip-level">
                <div class="strip-fader"><span class="strip-label">Volume</span>${fader('Master output volume', 80)}</div>
                <div class="strip-meter"><span class="strip-label">Level</span>${meter('Master output', -10, -6)}
                  <span class="meter-reading">−10 dBFS</span></div>
              </div>
              <small class="strip-note">Applied to WAV only when selected in export options.</small>
            </section>
          </div>
          <p class="mix-note">Example signal levels and held peaks. Open Oscilloscopes for channel traces.</p>
          <details class="mix-scopes"${query.get('view') === 'scopes' ? ' open' : ''}>
            <summary class="control-button">Oscilloscopes</summary>
            <div class="scope-grid">${channels.map(wave).join('')}</div>
          </details>
        </main>
        <footer class="mock-status" role="status">Monitor mix · ${chip}<span>Song Volume is saved with the song · Master Output is live monitoring</span></footer>
      </div>
      <dialog class="mix-export" aria-labelledby="export-title">
        <form method="dialog">
          <header><h2 id="export-title">Export / mixdown</h2><p>Render the full song to a file.</p></header>
          <div class="export-body">
            <label class="export-format">Format
              <select class="control-input" id="export-format">
                <option value="wav">WAV audio</option><option value="midi">MIDI</option>
                ${isGameBoy ? '<option value="uge">hUGETracker (UGE)</option>' : ''}
                <option value="json">JSON</option>
              </select>
            </label>
            <fieldset id="wav-options">
              <legend>WAV mixdown options</legend>
              <p class="export-help">These export-only options are separate from the monitoring state shown on the Mix page.</p>
              <label class="export-check"><input type="checkbox"> Use master output level</label>
              <label class="export-check"><input type="checkbox"> Respect current Solo</label>
              <details ${query.get('view') === 'export' ? 'open' : ''}>
                <summary class="control-button">Advanced audio options</summary>
                <label class="export-check"><input type="checkbox"> EQ</label>
                <label class="export-check"><input type="checkbox"> Compression</label>
              </details>
            </fieldset>
            <p id="authored-export" hidden>This format exports the authored song. WAV mixdown options do not apply.</p>
            <p class="export-help">In Desktop, the next step opens the system Save dialog.</p>
          </div>
          <footer class="control-row">
            <button class="control-button" value="cancel">Cancel</button>
            <button class="control-button primary" value="save">Choose destination…</button>
          </footer>
        </form>
      </dialog>
    </div>
    ${BB.caption('12 Mix page · Desktop', [
      `<a href="${variants({})}">NES example</a> · <a href="${variants({ chip: 'gameboy' })}">Game Boy example</a>`,
      'Song Volume is saved with the song; Master Output is live monitoring and remains a separate control.',
      'Channel faders are vertical and chip-dependent. WAV can use Master Output only when selected in export options.',
      'Mute and Solo are shared with the Channels control in the app bar.',
      `<a href="${variants({ ...(isGameBoy ? { chip: 'gameboy' } : {}), view: 'export' })}">WAV options example</a> · no file is written by the mockup.`,
    ])}`;

  const dialog = document.querySelector('.mix-export');
  const exportButton = document.getElementById('open-export');
  exportButton.addEventListener('click', () => dialog.showModal());
  dialog.addEventListener('close', () => exportButton.focus());
  document.getElementById('export-format').addEventListener('change', (event) => {
    const wav = event.target.value === 'wav';
    document.getElementById('wav-options').hidden = !wav;
    document.getElementById('authored-export').hidden = wav;
  });
  document.getElementById('reset-levels').addEventListener('click', () => {
    for (const slider of document.querySelectorAll('.mix-strip:not(.master-strip) .range-value input[type="range"]')) {
      slider.value = '100';
      slider.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  for (const button of document.querySelectorAll('[data-analyser]')) {
    button.addEventListener('click', () => {
      const enabled = button.getAttribute('aria-pressed') !== 'true';
      button.setAttribute('aria-pressed', enabled);
      button.textContent = `Analyser ${enabled ? 'on' : 'off'}`;
      document.querySelector(`[data-trace="${button.dataset.analyser}"]`).hidden = !enabled;
      document.querySelector(`[data-scope-off="${button.dataset.analyser}"]`).hidden = enabled;
    });
  }
  function showMeter(strip, level, audible) {
    const element = strip.querySelector('.mix-meter');
    element.toggleAttribute('data-silent', !audible);
    element.setAttribute('aria-valuenow', audible ? level : -60);
    element.setAttribute('aria-valuetext', audible ? units(level) : 'No signal');
    strip.querySelector('.meter-reading').textContent = audible ? units(level) : 'No signal';
  }
  document.addEventListener('mock-monitoring-change', ({ detail: { mute, solo } }) => {
    let anyAudible = false;
    for (const { id, name, level } of channels) {
      const audible = !mute.has(String(id)) && (!solo.size || solo.has(String(id)));
      anyAudible ||= audible;
      showMeter(document.querySelector(`[data-strip="${id}"]`), level, audible);
      document.querySelector(`[data-trace="${id}"] path`).setAttribute('d', audible ? scopePaths[name] : 'M0 19H176');
    }
    showMeter(document.getElementById('master-strip'), -10, anyAudible);
  });
  if (query.get('view') === 'export') dialog.showModal();
}

export default {
  slug: '12-mixer-page',
  title: 'Desktop Mockup 12 - Mix and WAV Mixdown',
  widths: ['1024', '1280', '1920'],
  variants: [
    { suffix: 'gameboy', query: { chip: 'gameboy' }, widths: ['1024'] },
    { suffix: 'wav-options', query: { view: 'export' }, widths: ['1280'] },
    { suffix: 'oscilloscopes', query: { view: 'scopes' }, widths: ['1280'] },
  ],
  style: `
  .mix-demo .app { min-block-size: 100vh; grid-template-rows: auto 1fr auto; font: var(--bb-font-body); }
  .mix-workspace { min-width: 0; padding: var(--bb-space-8); }
  .mix-header { display: flex; flex-wrap: wrap; gap: var(--bb-space-5); align-items: center; justify-content: space-between; margin-bottom: var(--bb-space-6); }
  .mix-header h1 { margin: 0; font: var(--bb-font-heading); }
  .mix-header p, .mix-export p { margin: var(--bb-space-2) 0 0; color: var(--muted); }
  .song-volume-control { display: grid; grid-template-columns: minmax(0, 1fr) minmax(260px, 360px); gap: var(--bb-space-5); align-items: center; margin-bottom: var(--bb-space-6); padding: var(--bb-space-5); border: 1px solid var(--edge); border-inline-start: 4px solid var(--accent); border-radius: var(--bb-radius-lg); background: var(--panel-2); }
  .song-volume-copy h2 { display: flex; flex-wrap: wrap; align-items: center; gap: var(--bb-space-3); margin: 0; font: var(--bb-font-body-strong); }
  .song-volume-copy p { margin: var(--bb-space-2) 0 0; color: var(--muted); }
  .song-volume-setting { display: grid; gap: var(--bb-space-2); min-width: 0; }
  .song-volume-setting .range-value { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: var(--bb-space-3); }
  .song-volume-setting input[type="range"] { width: 100%; }
  .song-volume-setting .value-field input { inline-size: 58px; padding-inline: var(--bb-space-2); }
  .mix-rack { display: grid; grid-template-columns: repeat(auto-fit, minmax(136px, 1fr)); border: 1px solid var(--edge); border-radius: var(--bb-radius-lg); overflow: hidden; }
  .mix-strip { --strip-accent: var(--ch, var(--accent)); min-width: 0; padding: var(--bb-space-5); display: grid; align-content: start; gap: var(--bb-space-4); border-block-start: 4px solid var(--strip-accent); border-inline-end: 1px solid var(--edge); border-block-end: 1px solid var(--edge); background: var(--panel); }
  .master-strip { background: var(--panel-2); }
  .strip-head { display: grid; grid-template-rows: auto auto auto; gap: var(--bb-space-2); }
  .strip-head h3 { display: flex; align-items: center; gap: var(--bb-space-3); margin: 0; min-block-size: 22px; font: var(--bb-font-body-strong); }
  .strip-source, .meter-reading { font: var(--bb-font-mono); }
  .channel-state { color: var(--muted); font: var(--bb-font-caption); }
  .strip-level { display: grid; grid-template-columns: 1fr 1fr; gap: var(--bb-space-2); }
  .strip-fader, .strip-meter { display: grid; grid-template-rows: auto auto; gap: var(--bb-space-2); justify-items: center; align-content: start; }
  .strip-label { color: var(--muted); font: var(--bb-font-caption); }
  .strip-level .value-field input { inline-size: 44px; padding-inline: var(--bb-space-2); }
  .strip-level .range-value-vertical input[type="range"] { appearance: none; background: transparent; cursor: ns-resize; }
  .strip-level .range-value-vertical input[type="range"]::-webkit-slider-runnable-track {
    inline-size: 100%; block-size: 6px; border-radius: var(--bb-radius-sm);
    background: color-mix(in srgb, var(--edge), var(--text) 48%);
  }
  .strip-level .range-value-vertical input[type="range"]::-webkit-slider-thumb {
    appearance: none; inline-size: 12px; block-size: 28px; margin-block-start: -11px;
    background: color-mix(in srgb, var(--strip-accent), var(--text) 23%);
    border: 1px solid var(--bb-color-surface-sunken); border-radius: var(--bb-radius-sm);
  }
  @media (forced-colors: active) {
    .strip-level .range-value-vertical input[type="range"] { appearance: auto; }
    .strip-level .range-value-vertical input[type="range"]::-webkit-slider-runnable-track { background: CanvasText; }
    .strip-level .range-value-vertical input[type="range"]::-webkit-slider-thumb { background: Highlight; border-color: CanvasText; }
  }
  .locked-fader { display: grid; justify-items: center; gap: var(--bb-space-3); color: var(--muted); font: var(--bb-font-caption); }
  .locked-fader input { margin: 0; writing-mode: vertical-lr; direction: rtl; block-size: 40px; inline-size: 152px; }
  .locked-fader span, .meter-reading { display: grid; align-items: center; min-block-size: 28px; white-space: nowrap; }
  .meter-reading { font: var(--bb-font-caption); }
  .mix-meter { position: relative; min-block-size: 152px; inline-size: 16px; border: 1px solid var(--edge); border-radius: var(--bb-radius-sm); background: var(--bb-color-surface-sunken); }
  .meter-fill { position: absolute; inset-inline: 2px; inset-block-end: 2px; background: color-mix(in srgb, var(--strip-accent), var(--text) 30%); }
  .meter-peak { position: absolute; inset-inline: 0; block-size: 2px; background: var(--text); }
  .mix-meter[data-silent] > span { visibility: hidden; }
  .mix-strip .channel-actions { justify-content: center; }
  .strip-note, .mix-note { color: var(--muted); font: var(--bb-font-caption); }
  .mix-note { margin: var(--bb-space-5) 0; }
  .mix-scopes summary { display: list-item; text-align: start; list-style-position: inside; width: max-content; }
  .scope-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(185px, 1fr)); gap: var(--bb-space-4); margin-top: var(--bb-space-4); }
  .scope-cell { border: 1px solid var(--edge); border-radius: var(--bb-radius-md); padding: var(--bb-space-4); }
  .scope-cell button { margin-inline-start: auto; }
  .scope-trace, .scope-off { margin-top: var(--bb-space-3); block-size: 38px; color: var(--muted); }
  .scope-off:not([hidden]) { display: grid; align-content: center; }
  .scope-trace svg { width: 100%; height: 100%; }
  .scope-trace path { fill: none; stroke: color-mix(in srgb, var(--ch), var(--text) 48%); stroke-width: 1.5; vector-effect: non-scaling-stroke; }
  .mix-export { width: min(92vw, 520px); max-height: 80vh; padding: 0; background: var(--menu-bg); color: var(--text); border: 1px solid var(--edge); border-radius: var(--bb-radius-lg); font: var(--bb-font-body); }
  .mix-export::backdrop { background: var(--bb-color-scrim); }
  .mix-export header, .mix-export footer, .export-body { padding: var(--bb-space-6); }
  .mix-export h2 { margin: 0; font: var(--bb-font-heading); }
  .mix-export header, .mix-export footer { background: var(--panel-2); }
  .mix-export footer { justify-content: flex-end; }
  .export-format { display: grid; gap: var(--bb-space-3); font: var(--bb-font-body-strong); }
  .mix-export fieldset { margin: var(--bb-space-5) 0 0; padding: var(--bb-space-5); border: 1px solid var(--edge); border-radius: var(--bb-radius-md); }
  .mix-export legend { font: var(--bb-font-body-strong); }
  .export-check { display: flex; align-items: center; min-block-size: 28px; gap: var(--bb-space-3); }
  .mix-export details { margin-top: var(--bb-space-3); }
  .mix-export summary { display: list-item; list-style-position: inside; width: max-content; }
  .mix-export .export-help { margin-top: var(--bb-space-5); font: var(--bb-font-caption); }
  @media (max-width: 1099px) {
    .mix-workspace { padding: var(--bb-space-5); }
    .mix-strip { padding-inline: var(--bb-space-3); }
    .song-volume-control { grid-template-columns: minmax(0, 1fr); }
  }
  `,
  script: `(${renderMix.toString()})();\n`,
};
