import { useRef } from 'react';
import { eventBus } from '@beatbax/app-core/utils/event-bus';
import {
  settingTheme,
  settingToolbarStyle,
  settingShowToolbar,
  settingShowTransportBar,
  settingShowPatternGrid,
  settingEditingMode,
  settingShowChannelMixer,
  settingShowSongVisualizer,
  settingPatternGridAutoFollow,
  settingVizBgEffect,
  settingVizBgImage,
  settingFeatureChannelMixer,
  settingTrackerLengthShrink,
  settingTrackerKnobLayout,
  settingTrackerStepRows,
} from '@beatbax/app-core/stores/settings.store';
import {
  normalizeKnobBarPlacement,
  normalizeNoteLengthShrink,
  normalizeStepRowLayout,
} from '@beatbax/app-core/editor/step-editor-options';
import { normalizeEditingMode } from '@beatbax/app-core/utils/editing-mode';
import { useStoreValue } from '../../hooks/useStoreValue';
import { NoteText, RadioGroup, SectionHeading, SelectField, ToggleRow } from './form';

export function GeneralSettingsSection(): React.JSX.Element {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const theme = useStoreValue(settingTheme);
  const toolbarStyle = useStoreValue(settingToolbarStyle);
  const showToolbar = useStoreValue(settingShowToolbar);
  const showTransportBar = useStoreValue(settingShowTransportBar);
  const editingMode = useStoreValue(settingEditingMode);
  const showChannelMixer = useStoreValue(settingShowChannelMixer);
  const showSongVisualizer = useStoreValue(settingShowSongVisualizer);
  const autoFollow = useStoreValue(settingPatternGridAutoFollow);
  const vizBgEffect = useStoreValue(settingVizBgEffect);
  const vizBgImage = useStoreValue(settingVizBgImage);
  const featureChannelMixer = useStoreValue(settingFeatureChannelMixer);
  const trackerLengthShrink = useStoreValue(settingTrackerLengthShrink);
  const trackerKnobLayout = useStoreValue(settingTrackerKnobLayout);
  const trackerStepRows = useStoreValue(settingTrackerStepRows);
  const clearVisualizerImage = (): void => {
    settingVizBgImage.set('');
    eventBus.emit('song-visualizer:settings-changed', { key: 'bgImage', value: '' });
  };

  return (
    <div className="bb-settings-section">
      <SectionHeading>Workspace</SectionHeading>

      <RadioGroup
        label="Editing mode"
        name="bb-settings-editing-mode"
        onChange={(value) => settingEditingMode.set(normalizeEditingMode(value))}
        options={[
          { value: 'visual', label: 'Visual' },
          { value: 'code', label: 'Code' },
        ]}
        value={editingMode}
      />

      <NoteText>Visual edits songs with the Pattern Grid and Pattern Tracker. Code edits the .bax source directly, with Problems/Output and the Visualizer, Help and Copilot side panel. Both edit the same song and share undo; switch any time from the toolbar or View menu. Fullscreen Visualizer (F11) works in both.</NoteText>

      <SectionHeading>Appearance</SectionHeading>

      <RadioGroup
        label="Theme"
        name="bb-settings-theme"
        onChange={(value) => {
          settingTheme.set(value as 'dark' | 'light' | 'system');
          if (value === 'system') {
            (window as any).__beatbax_themeManager?.followSystem();
          } else {
            (window as any).__beatbax_themeManager?.setTheme(value as 'dark' | 'light');
          }
        }}
        options={[
          { value: 'dark', label: 'Dark' },
          { value: 'light', label: 'Light' },
          { value: 'system', label: 'System' },
        ]}
        value={theme}
      />

      <NoteText>System follows your OS preference (Settings - Appearance on Windows/macOS). Changes automatically when your OS switches between light and dark mode.</NoteText>

      <RadioGroup
        label="Toolbar style"
        name="bb-settings-toolbar-style"
        onChange={(value) => {
          settingToolbarStyle.set(value as 'icons+labels' | 'icons');
          (window as any).__beatbax_toolbar?.setStyle(value);
        }}
        options={[
          { value: 'icons+labels', label: 'Icons with labels' },
          { value: 'icons', label: 'Icons only' },
        ]}
        value={toolbarStyle}
      />

      <SectionHeading>Panels</SectionHeading>

      <ToggleRow
        checked={showToolbar}
        label="Show toolbar"
        onChange={(value) => {
          settingShowToolbar.set(value);
          eventBus.emit('panel:toggled', { panel: 'toolbar', visible: value });
        }}
      />
      <ToggleRow
        checked={showTransportBar}
        label="Show transport bar"
        onChange={(value) => {
          settingShowTransportBar.set(value);
          eventBus.emit('panel:toggled', { panel: 'transport-bar', visible: value });
        }}
      />
      <ToggleRow
        checked={showChannelMixer}
        disabled={!featureChannelMixer}
        label="Show channel mixer"
        onChange={(value) => {
          settingShowChannelMixer.set(value);
          eventBus.emit('panel:toggled', { panel: 'channel-mixer', visible: value });
        }}
        title={featureChannelMixer ? '' : 'Enable Channel Mixer in Settings - Features first'}
      />
      <ToggleRow
        checked={showSongVisualizer}
        label="Show Visualizer tab (Code mode)"
        onChange={(value) => {
          settingShowSongVisualizer.set(value);
          eventBus.emit('panel:toggled', { panel: 'song-visualizer', visible: value });
        }}
      />
      <ToggleRow
        checked={autoFollow}
        label="Auto-follow Pattern Grid"
        onChange={(value) => settingPatternGridAutoFollow.set(value)}
        title="Scroll newly added, duplicated or moved blocks into view. Scroll only — never changes zoom, and never overrides a manual scroll (FR-008)."
      />

      <SectionHeading>Step editor</SectionHeading>

      <RadioGroup
        label="Knob bar"
        name="bb-settings-knob-layout"
        onChange={(value) => settingTrackerKnobLayout.set(normalizeKnobBarPlacement(value))}
        options={[
          { value: 'auto', label: 'Auto' },
          { value: 'right', label: 'Beside the steps' },
          { value: 'below', label: 'Below the steps' },
        ]}
        value={trackerKnobLayout}
      />

      <NoteText>Auto docks the knobs beside the steps when the window is wide enough to still show a full row of 16 step cells, and keeps them below otherwise. Either way the bar stays pinned to the bottom of the step editor, so a longer pattern no longer scrolls it out of view.</NoteText>

      <RadioGroup
        label="Step cells"
        name="bb-settings-step-rows"
        onChange={(value) => settingTrackerStepRows.set(normalizeStepRowLayout(value))}
        options={[
          { value: 'wrap', label: 'Rows of 16' },
          { value: 'scroll', label: 'One row' },
        ]}
        value={trackerStepRows}
      />

      <NoteText>Rows of 16 break the pattern into rows at every bar; One row keeps every step in a single row that scrolls sideways.</NoteText>

      <RadioGroup
        label="Shorter note leaves"
        name="bb-settings-length-shrink"
        onChange={(value) => settingTrackerLengthShrink.set(normalizeNoteLengthShrink(value))}
        options={[
          { value: 'rests', label: 'Rests' },
          { value: 'delete', label: 'Deleted cells' },
        ]}
        value={trackerLengthShrink}
      />

      <NoteText>Turning the Length knob down releases the cells the note gives up. Rests keeps the pattern's length and its alignment with the other channels; Deleted cells removes them so later cells shift left. Growing a note always pushes later cells right.</NoteText>

      <div>
        <SelectField
          label="Song visualizer background"
          onChange={(value) => {
            const next = value as 'none' | 'starfield' | 'scanlines' | 'matrix-rain' | 'custom-image';
            settingVizBgEffect.set(next);
            if (next !== 'custom-image') clearVisualizerImage();
            eventBus.emit('song-visualizer:settings-changed', { key: 'bgEffect', value: next });
          }}
          options={[
            { value: 'none', label: 'None' },
            { value: 'starfield', label: 'Starfield' },
            { value: 'scanlines', label: 'CRT Scanlines' },
            { value: 'matrix-rain', label: 'Matrix Rain' },
            { value: 'custom-image', label: 'Custom image' },
          ]}
          value={vizBgEffect}
        />

        {vizBgEffect === 'custom-image' ? (
          <div className="bb-settings-row bb-settings-row--column">
            <span className="bb-settings-label">Visualizer background image</span>
            <div className="bb-settings-img-controls">
              <input
                accept="image/*"
                className="bb-settings-file"
                id="bb-viz-bg-image-input"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = (loadEvent) => {
                    const dataUrl = loadEvent.target?.result as string;
                    if (!dataUrl) return;
                    settingVizBgImage.set(dataUrl);
                    eventBus.emit('song-visualizer:settings-changed', { key: 'bgImage', value: dataUrl });
                  };
                  reader.readAsDataURL(file);
                }}
                ref={fileInputRef}
                style={{ display: 'none' }}
                type="file"
              />
              <button
                className="bb-settings-btn"
                onClick={() => fileInputRef.current?.click()}
                type="button"
              >
                {vizBgImage ? 'Replace image' : 'Upload image'}
              </button>
              <button
                className="bb-settings-btn bb-settings-btn--danger"
                onClick={() => {
                  clearVisualizerImage();
                  settingVizBgEffect.set('none');
                  eventBus.emit('song-visualizer:settings-changed', { key: 'bgEffect', value: 'none' });
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                style={{ display: vizBgImage ? '' : 'none' }}
                type="button"
              >
                Clear
              </button>
            </div>
            <div className="bb-settings-img-preview-wrap">
              {vizBgImage ? (
                <>
                  <img alt="Background preview" className="bb-settings-img-preview" src={vizBgImage} />
                  <span className="bb-settings-img-name">Current image</span>
                </>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function resetGeneralDefaults(): void {
  settingTheme.set('system');
  (window as any).__beatbax_themeManager?.followSystem();
  settingToolbarStyle.set('icons+labels');
  settingShowToolbar.set(true);
  settingShowTransportBar.set(true);
  settingShowPatternGrid.set(true);
  settingEditingMode.set('visual');
  settingShowChannelMixer.set(true);
  settingShowSongVisualizer.set(false);
  settingVizBgEffect.set('none');
  settingVizBgImage.set('');
}
