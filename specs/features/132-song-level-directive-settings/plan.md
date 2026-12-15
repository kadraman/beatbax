# Implementation Plan: Song-level directive settings (Desktop)

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-15 | **Branch**: `feat/132-song-level-directive-settings`

## Summary

Add a Song Settings summary with an in-place editor under Song Metadata in
Desktop Visual Mode using existing `.bax` directives. Reuse the current
source-edit and parse pipeline, the existing
Transport BPM editor, and the Mix page for persisted Song Volume. Keep chip
identity read-only for existing songs and offer region selection only for NES
and SMS.

## Technical context

- **Packages / surfaces**: `apps/desktop`, `packages/app-core`, mockups under `specs/global/mockups/`
- **Language**: TypeScript (strict), ESM
- **Testing**: Jest via `npm test`; targeted app-core and renderer tests
- **Client profile**: desktop-full
- **Performance / constraints**: Existing parse and source-edit paths only; no new runtime engine work

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or undocumented language behavior
- [x] AST / ISM / scheduler / expansion impact identified: none
- [x] Plugins remain isolated; core does not gain plugin dependencies
- [x] Determinism and compatibility preserved
- [x] Tests planned for new behavior

## Project structure

- Song Settings UI in
  `apps/desktop/src/renderer/src/features/song-page/DesktopSongPage.tsx`, with
  directive projection in `packages/app-core/src/editor/song-page-model.ts`.
- Persisted Song Volume UI in
  `apps/desktop/src/renderer/src/features/mixer/DesktopChannelMixer.tsx`.
- Song page tests in `apps/desktop/tests/desktop-song-page.test.ts` and focused
  Mix tests in `apps/desktop/tests/desktop-channel-mixer.test.ts`.
- Mockup source and captures under `specs/global/mockups/`.

## Implementation

### AST changes

None. Read/write existing `bpm`, `stepsPerBar`, `scale`, `chip`, and `volume`
directives through existing parser/source-writeback contracts.

### Parser / grammar changes

None. Reuse current parser validation, including scale diagnostics and the
existing NES/SMS region rules. Do not expose deprecated `time` or ignored
`ticksPerStep`.

### CLI changes

None.

### Desktop / web UI changes

- Show a compact summary below Song Metadata. Open the controls in place with
  **Edit settings** and return to the summary after Save or Cancel.
- Show BPM while retaining the Transport as the only tempo editor.
- Use the Song page's existing `onApplySource` callback to apply the changed
  directives in one undoable edit per save. Cancel leaves source untouched.
- Add `stepsPerBar` and scale root/mode/enforcement controls.
- Show chip identity read-only; show NTSC/PAL only for NES/SMS.
- Add persisted Song Volume to Mix and distinguish it from live Master Output.

### Export changes

None. Keep WAV's use-Master-Output option independent from Song Volume.

### Documentation updates

Keep the existing grammar/directive documentation authoritative; document
control placement and the Song Volume / Master Output distinction in the
feature and relevant Mix UI guidance.

## Testing strategy

### Unit tests

- Verify saving changed directives produces the expected source and one undo
  transaction. Verify cancelling doesn't write to source.
- Verify region is offered only for NES/SMS and chip identity is not editable
  from Song Settings.

### Integration tests

- Round-trip BPM, `stepsPerBar`, scale, region, and Song Volume through parse and
  UI source state.
- Verify Master Output does not write source and WAV export options remain
  independent.

### Manual / QA

- Compare Song and Mix pages in both themes.
- Check that the summary appears below metadata with no controls open, that
  saving refreshes its values, and that cancelling discards draft changes.
- Verify the BPM action leads to the existing Transport control and the
  settings panel does not create a duplicate tempo editor.

## Migration and compatibility

No migration. Existing `.bax` files remain valid and unchanged until a
source-backed setting is edited.

## Open implementation questions

None for the design in this draft; parser validation remains the authority for
`stepsPerBar` and scale values.
