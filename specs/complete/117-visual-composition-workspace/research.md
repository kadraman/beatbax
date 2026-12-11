# Research: Visual composition workspace

**Spec**: [spec.md](spec.md)

Research and mockups come before `plan.md`. Record findings and decisions here, then answer the spec's open questions.

**Status**: pass 2 complete, decisions accepted 2026-12-07. Verification items were checked against the BeatBax repo (see [Verified in the repo](#verified-in-the-repo-2026-12-07)), and the author answered the conflicts (see [Author decisions](#author-decisions-2026-12-07)). The accepted decisions are copied into [spec.md](spec.md#resolved-decisions). A first set of mockups exists in [mockups/](../../global/mockups/117-visual-composition-workspace/index.html). The current composer Song screen was checked in the emulator on 2026-12-08 (T001a).

## How this pass was done, and its limits

- **Read**: issue [#287](https://github.com/kadraman/beatbax/issues/287), `spec.md`, the FM-1 contracts (`specs/global/ui.md`, `hardware.md`, `memory.md`), FM-1 spec 005 (graphical composer) and the 002/003 research notes on the song model.
- **Second pass (2026-12-06)**: specs 113, 116, 105, 014, 100, 103, 108 and the BeatBax DAW channel mixer spec were in fact available and are now read; see [Second pass](#second-pass-what-the-existing-beatbax-specs-change). Still **not read**: BeatBax specs 008 (song composition abstractions) and 087 (pattern combination preview), `specs/global/language.md` and the BeatBax language docs. Anything that depends on them is marked **verify** and listed under [Open items for the author](#open-items-for-the-author).
- **Web sources** are listed at the end as `[S#]`. Forum posts are anecdotal and marked as such. Product behaviour is paraphrased; nothing is copied, and no product look or branding is proposed.
- Findings are separated from judgement: **Evidence** says what the sources show, **Implication** is my reasoning for BeatBax.

## Questions

1. How do grooveboxes, step sequencers and trackers (hardware and software) separate "arrange patterns" from "arrange song sections", and how do they name those pages?
2. How do they show patterns of different lengths playing together (polymeter), and which cells can be edited?
3. What drag-and-drop, right-click and keyboard conventions do composers expect for moving, duplicating and replacing blocks?
4. How is silence shown in arrangement views?
5. Which four parameters belong on the knob bar for each selection type (pulse, wave, noise, sample notes; instruments; patterns), per chip?
6. What fits on the FM-1's 240 × 240 screen with its encoders and buttons, and what page order does the Felucca firmware allow?
7. Where should the bank drawer sit so it does not compete with the step editor and the mixer?

## Mockups to produce

**Produced 2026-12-07** in [mockups/](../../global/mockups/117-visual-composition-workspace/index.html): HTML/CSS sources sharing [`vocab.css`](../../global/mockups/117-visual-composition-workspace/vocab.css) and [`vocab.js`](../../global/mockups/117-visual-composition-workspace/vocab.js), with PNG captures in `../../global/mockups/117-visual-composition-workspace/png/`. Data is illustrative. The current composer Song screen was checked in the emulator on 2026-12-08 ([Emulator check](#emulator-check-t001a-2026-12-08)). Amended FM-1 screens are still unchecked on hardware; that validation belongs to FM-1 feature 012.

| Mockup | Image |
|--------|-------|
| Sequence page, 1920 px (drawer pushes) | [01-sequence-page-1920.png](../../global/mockups/117-visual-composition-workspace/png/01-sequence-page-1920.png) |
| Sequence page, 1024 px (drawer overlays) | [01-sequence-page-1024.png](../../global/mockups/117-visual-composition-workspace/png/01-sequence-page-1024.png) |
| Song page: section buttons, form, role lanes, sequence drop, classic-song notice | [02-song-page.png](../../global/mockups/117-visual-composition-workspace/png/02-song-page.png) |
| Step editor: Alone, Alone + ghosts, Together, Cycle window, pages of 16 | [03-step-editor-scopes.png](../../global/mockups/117-visual-composition-workspace/png/03-step-editor-scopes.png) |
| Context menu, bank drag, copy drag, refused drop, keyboard path | [04-context-menu-drag.png](../../global/mockups/117-visual-composition-workspace/png/04-context-menu-drag.png) |
| Silence on grid, banks and step editor | [05-silence.png](../../global/mockups/117-visual-composition-workspace/png/05-silence.png) |
| Knob bar: pulse note, shared effect prompt, noise note, instrument with Live off | [06-knob-bar.png](../../global/mockups/117-visual-composition-workspace/png/06-knob-bar.png) |
| FM-1 240 × 240 screens at 2× and 1×, button map | [07-fm1-screens.png](../../global/mockups/117-visual-composition-workspace/png/07-fm1-screens.png) |

To view the sources, serve the folder (for example `python -m http.server --directory specs/global/mockups/117-visual-composition-workspace`) and open `index.html`.

Planned list:

- Visual Mode overview in Sequence mode: grid, bank drawer open, step editor resized taller, knob bar, mixer.
- Section mode: section buttons, role lanes, Sequence Bank, creating a section.
- Step editor in Alone, Alone with ghosts and Together scopes, including patterns of 4, 16 and 32 steps in one window.
- Block context menu and drag states (insertion marker, invalid target, copy drag).
- Silence: rest-only blocks on the grid and in banks.
- Knob bar for a pulse note, a noise note and an instrument.
- FM-1 240 × 240 screens for the same pages, using the shared step cell, colours and selection outline.
- Narrow window (1024 px) and wide window (1920 px) layouts.

Additional constraints from this research (apply to every mockup):

- Every mockup that shows the step editor must show **one individual note selected with its FX visible and editable**, not just a block-level view. This is the test of the groovebox idea.
- The look is a groovebox / hardware-rack feel (chunky lit step cells, fixed channel colours, knob bar) and is not a copy of any product; no console-shell styling.
- The current composer's Song screen was checked in the emulator (T001a). Amended FM-1 layouts are legible only after FM-1 feature 012 validates them.

## References to study

- Hardware grooveboxes and step sequencers (generic conventions only; no product look or branding is copied).
- Trackers: hUGETracker, LSDJ, FamiTracker and similar chiptune tools, for channel and pattern conventions.
- Clip-launch and arrangement views in DAWs, for drag-and-drop and polymeter display.
- [hugelton/Felucca](https://github.com/hugelton/Felucca) for FM-1 screen, encoder and button constraints.

## Findings

### Headline findings

1. **A BeatBax `section` is the same shape as a tracker "order" and a DAW "scene".** hUGETracker's order is one row of four pattern indices, one per channel; the order table is the song structure [S6]. A section with `mel / harm / bass / perc` roles is that row. Ableton scenes are the same idea for launching [S11]. Section mode therefore has strong precedent and familiar vocabulary.
2. **Tools name pages by level of detail, and the FM-1 contract already does.** LSDJ orders its screens Song → Chain → Phrase → Instrument → Table "after level of detail" [S2]. FM-1 `ui.md` already defines Song / Pattern / Sequence / Instrument / Mix. Reusing those words gives desktop and FM-1 one vocabulary for free (see conflict 8 below).
3. **Combination editing is a gap in the tracker family.** LSDJ/M8 show one phrase at a time; a forum answer says the M8 has no view of all tracks' sequences side by side [S4, anecdotal]. hUGETracker shows all four channels of the current order together but patterns are one fixed length [S6]. Elektron-style boxes allow per-track lengths but show one track's steps at a time [S8]. The "Together" scope in the spec is a real differentiator, not a convention to copy.
4. **Polymeter needs an explicit loop-restart rule and the restart point must be visible.** Elektron per-track length works only when the master length is infinite or a common multiple; mismatches cause restarts mid-pattern and many forum complaints [S8].
5. **Reuse versus unique copy is a solved distinction.** Bitwig's "alias" clip is a linked duplicate and a plain duplicate is a unique clip [S12]. That is exactly BeatBax's linked Dup versus Clone Unique.
6. **Silence occupies time and must stay visible.** LSDJ users pad chains with empty phrases that still take up their full length [S4]. Hiding rest-only blocks would break alignment between lanes.
7. **A contextual four-knob bar has direct hardware precedent.** Roland MC-307 knobs are reassignable groups, for example filter ADSR or four arpeggiator parameters [S13]; FM-1 spec 005 already binds K1–K4 to four labelled parameters per page.
8. **Two conflicts with existing contracts must be resolved by the author** (see [Conflicts](#conflicts-with-existing-contracts-and-spec-117-itself)).

### Q1. Arrange patterns versus arrange sections; naming

**Evidence**

- **LSDJ**: Song screen places numbered chains in four channel columns; a chain is a list of phrases with a transpose column; a phrase holds notes. Screens sit on a 5 × 3 map navigated with SELECT + direction; the main row runs Song → Chain → Phrase → Instrument → Table [S2, S3]. Double-tapping A in an empty slot creates the next unused chain or phrase [S3]. Each phrase number is independent, so copying to a new number is how variations are made [S5].
- **M8**: same model with eight tracks; a phrase may be cut short, a chain has user-defined length, chains string into a track [S4].
- **hUGETracker**: pattern = 64 rows for one channel; order = row of four pattern indices; the grid updates when an order is selected; right-click menu and hotkeys expose the same actions [S6]. GB Studio's music editor wraps hUGE with a left list of songs and instruments, a middle editor and a right instrument panel [S15].
- **Furnace / FamiTracker style**: order lists can be per channel ("channel-ordering") rather than per whole row; one tracker author describes choosing that [S7].
- **Roland MC-505**: pattern play versus song mode via a PTN/SONG toggle; RPS phrases are pointers to existing pattern parts, not copies [S13].
- **Ableton**: Session (clips and scenes) versus Arrangement (timeline); Tab during a drag moves clips between them [S11].

**Implication for BeatBax**

- Sequence mode ≈ channel-ordering (`seq` per channel, LSDJ chain level). Section mode ≈ order row / scene (`section` + `form`).
- "Mode" is already taken by Visual/Code (116). Use **page** names, not mode names, for the two arrange views.
- Proposed names (shared with FM-1): **Song** (sections and form), **Sequence** (patterns on channel lanes), **Pattern** (step editor), **Instrument**, **Mix**. Banks live in a drawer, not a page.
- Caveat: on the FM-1 today the Song screen is a lane overview (005 / `ui.md`). Making it the section builder is a change to that contract.

### Q2. Patterns of different lengths together; which cells are editable

**Evidence**

- Elektron: per-pattern mode (all tracks one length) versus per-track mode (each track its own length and scale). In per-track mode a separate master length restarts all tracks; setting it to infinite gives true polymeter; a forum answer says to set it to the lowest common multiple of the track lengths [S8, S9; forum anecdotal]. Users report stutters and doubled beats when scales and master length disagree [S8, anecdotal].
- Volca-style boxes use "active step" and "step jump" for odd lengths [S10]. Pattern-language tools say each sequence repeats at its own length, giving natural polymeter [S16].
- LSDJ/M8 get polymeter from chains of different lengths per channel; the Song screen shows channels as independent columns [S2, S4].
- Nowhere in the sources is a "ghost pass" display described; that is the 113 behaviour in BeatBax.

**Implication**

- Each row keeps its own length; one **window** frames the view. Editable cells are only the first (original) pass of the *selected* pattern; every repeated or truncated pass is drawn as a ghost and cannot be selected for editing. This matches SC-003.
- Always draw the **loop restart marker** and the window length so the user can see when rows realign.
- Window default: the edited pattern's length. Offer a **Cycle** window (lowest common multiple) as an option, with a cap and a warning when it explodes (for example lengths 7 and 16 give 112).

### Q3. Drag, right-click and keyboard conventions

**Evidence**

- Ableton: Ctrl-drag (Windows) or Option-drag (Mac) copies; Delete removes; Ctrl/Cmd-D duplicates after the selection; Shift-click selects a range and Ctrl-click a non-adjacent set; clips and scenes reorder by drag-and-drop; context menus carry activate/deactivate and similar actions [S11].
- Dropping a clip on an occupied Live slot replaces it, and Live has no true move, only copy then clear [S11b, third-party wiki].
- Bitwig: duplicate as alias versus unique, with its own shortcut [S12].
- hUGETracker: right-click menu whose actions are all available as hotkeys [S6]. LSDJ: delete a chain with a two-button chord; double-tap to create [S3, S5].
- Hardware: hold a step and turn a knob to edit that step (Roland S-1 manual; Felucca does it with K1–K4) [S13, S14].

**Implication**

- Default drop **between** blocks = insert with an insertion marker (spec US1). Drop **onto** a block should not replace silently; offer replace via a modifier or a **Replace with…** menu item (undo exists, but placement is lost on replace).
- Copy modifier matches Ableton: Ctrl on Windows/Linux, Option on Mac; copy = linked duplicate (alias) by default, with **Clone unique** in the menu.
- Context menu items = today's actions: Move left/right, Duplicate, Delete, Swap, Insert, Clone unique, Edit, Go to code.
- Multi-select with Shift (range) and Ctrl/Cmd (set) is conventional and is needed for "Group into sequence" (Open question 3).
- Shortcuts must be scoped to Visual Mode so they never collide with the Monaco editor in Code mode.

### Q4. How silence is shown

**Evidence**

- LSDJ chain padding uses empty phrases that still count as full bars [S4].
- Ableton lets a clip be deactivated so it stays visible but does not play [S11c]; empty slots can carry or lose a stop button [S11d].
- From the 002/003 notes: a note token lasts 1 + sustain steps, rests are `.`, so a pattern of only rests has no note-on at all.

**Implication**

- **Dim, do not hide** rest-only blocks on the grid, in banks and in the step editor. Hiding breaks time alignment and makes the block hard to find and replace.
- Show duration on the dimmed block, and use a hatch or low-contrast fill, not only a colour change (accessibility).
- Sustain-only patterns: treat as silence only if they contain no note-on. **Verify** against BeatBax how a leading sustain across a pattern boundary behaves before finalising.

### Q5. Knob bar parameters per selection type

**Constraints that shape the answer**

- Effects live on note tokens (spec Open question 9). Instrument settings (duty, envelope, sweep, wave volume, noise width/clock) live on the instrument and affect every note that uses it. Knob values must say which of the two they write.
- Game Boy surface (from the 003 research and 008 spec): pulse duty, envelope (initial, direction, period), pulse-1 sweep; wave volume (only 0, 25, 50 or 100 percent) and wave table; noise width and clock; named effects `vib:depth,rate[,waveform[,duration[,delay]]]`, `arp:off1,off2,…`, `port:speed`, `bend:semitones[,curve[,delay[,time]]]`; pan.
- **Per-note volume is not expressible today.** FM-1 spec 005 D5 records that `:vol(n)` on sequence items is rejected by `beatbax verify`, so levels edit instrument volume only. See conflict 1 below.

**Evidence for the interaction model**

- Four-knob groups that change with context: MC-307 assignments (filter ADSR, or four arpeggiator parameters) [S13]; MC-505 knobs switch between envelope, LFO and FX groups [S13].
- FM-1 `ui.md` and 005 D4: K1–K4 always bind to four labelled parameters on the current page; ENV, LFO, FX and ARP buttons jump to the envelope, vibrato, effect-picker and arpeggio pages.
- Felucca: hold a step and turn K1–K4 to lock those parameters for that step [S14] (the step-parameter pattern, which BeatBax can mirror as "select note, turn knobs").

**Proposal: the knob bar is a four-knob page, with page tabs matching the FM-1 buttons** (this resolves "more than four").

| Selection | Page | K1 | K2 | K3 | K4 | Writes to |
|-----------|------|----|----|----|----|-----------|
| Pulse note | NOTE | Pitch | Length | Instrument (pick) | Pan | note token |
| Pulse note | VIB (LFO) | Depth | Rate | Waveform | Delay | note effect |
| Pulse note | ARP | Offset 1 | Offset 2 | Offset 3 | Speed *(verify)* | note effect |
| Pulse note | BEND / PORT | Semitones | Curve | Delay | Time (or Port speed) | note effect |
| Pulse instrument | SOUND | Duty | Volume | Env direction | Env period | instrument |
| Pulse 1 instrument | SWEEP | Time | Direction | Shift | — | instrument |
| Wave note | NOTE / VIB / ARP | as pulse, minus duty | | | | note |
| Wave instrument | SOUND | Volume (4 detents) | Shape (opens wave draw) | — | — | instrument |
| Noise note | NOTE | Length | Pan | Instrument | — | note token |
| Noise instrument | SOUND | Width (7 / 15) | Divisor | Shift | Env period | instrument |
| Pattern | PATTERN | Length | Instrument | Transpose *(verify)* | — | pattern / seq item |

Rules: label every knob with its target ("this note" or "instrument ×N uses"); stepped parameters use detents; one undo per completed drag (spec FR-013); where the table says *verify*, the parameter must be checked against the BeatBax language docs before it is promised.

Per chip: the same page names (NOTE, VIB, ARP, BEND, SOUND) with chip-specific knob labels, so FM-1's ENV / LFO / ARP / FX buttons keep one meaning across chips.

### Q6. FM-1 240 × 240 screen, controls and page order

**Hardware facts** (from `specs/global/hardware.md`): 240 × 240 ST7789-class LCD; a full RGB565 frame is about 115 KB so draw dirty regions; 14 buttons (OCT-, OCT+, FX, SELECT, ENV, LFO, EDIT, GLO, HOME, SAVE, ARP, SEQ, PLAY, REC), 27 note keys, 7 encoders (K1–K4, CURSOR/SELECT, PAGE/ALGORITHM, FINE/PRESETS) and MASTER.

**Correction to the research question.** Felucca is the HAL pinned for panel, LCD, USB and audio (feature 001); it does **not** impose a page order on BeatBax. The binding contract is BeatBax's own `ui.md`: SEQ cycles Song → Pattern → Sequence → Instrument → Mix; HOME backs out, hold HOME shows help; EDIT is the secondary-action modifier; every control has a job or an "unused here" response.

**Arithmetic for the step cell** (my calculation, to be confirmed on screen; assumes a bitmap font about 6 px per character, check `firmware/app/ui/gfx.c`):

- 16 steps as an **8 × 2 grid of 28 px cells** = 224 px wide plus 8 px margins, 56 px tall. A 3-character note name needs about 18 px, so it fits with padding. One dirty cell is 28 × 28 × 2 bytes ≈ 1.5 KB versus about 115 KB for a frame.
- 16 × 1 cells would be 15 px each: colour only, no note text. Fine for a minimap strip, not for editing.
- The knob bar is four 60 px columns, about 10 characters per label.
- One row of channel colour chips and a transport strip leaves about 100 px of height for a second arrangement strip or ghost rows.

**Precedent for conventions on the same hardware** (Felucca controls page, for recognition by FM-1 users, not to copy code): tap a page button for its page and again for the next; hold for a quick layer; double-tap to latch a layer; hold a step and turn K1–K4 for step parameters [S14].

**Testing without hardware:** a community emulator runs FM-1 firmware unchanged in a browser and natively [S14b]; use it to check legibility before hardware. Felucca also publishes a browser build of its firmware. Hardware sign-off is still required by the constitution for any flashing release.

**Proposed FM-1 mapping**

- SEQ cycles pages (see conflict 2 about order).
- ENV / LFO / ARP / FX select knob-bar pages, as in 005 D4.
- **EDIT held = the block context menu** (Move, Duplicate, Delete, Swap, Clone unique, Edit); double-tap latch as in Felucca.
- **Drag equivalent**: SELECT picks up a block, CURSOR moves it, SELECT drops, HOME cancels.
- Bank drawer on FM-1 = a list page opened from GLO or SAVE (to be fixed in mockups).

### Q7. Where the bank drawer sits

**Evidence** (weak; convention only): list/library panels sit on the left and editors/properties on the right in GB Studio's music editor [S15]; hUGETracker puts the order editor to the left of the tracker grid [S6]; Ableton's browser is a left panel (general knowledge, not re-verified here).

**Implication**

- **Left drawer**, because drag sources should be on the opposite side from the knob bar and properties, and because the left-to-right reading order is library → arrangement → properties.
- **Push, not overlay**, at 1280 px and wider. An overlay would cover drop targets while dragging from it, which defeats the main use. Below about 1280 px (the 1024 px case) use an overlay that **auto-closes after a drop** or collapses to an icon rail.
- The drawer must never cover the selected step cell (spec US3) or the mixer.
- Confidence: low to medium. Test this in the 1024 px and 1920 px mockups.

## Second pass: what the existing BeatBax specs change

Specs 113, 116, 105, 014, 100, 103 and the mixer spec were read after the first pass. Changes to the findings above:

1. **Much of the arranging already ships (113).** Clone Unique, Swap, Insert, the Pattern Bank strip with usage counts and Unused badges, Form-lane grips (move, duplicate, delete, clone section), `section` role edits and the All Channels slice view with ghost repeat passes are all complete. New in 117: the Sequence Bank, drag and drop, the context menu replacing text buttons, creating sequences and sections, Alone / Together scopes, the knob bar, resizing, silence and the FM-1 vocabulary. The spec's Problem list overstates "no way to build a section without code"; reword it as "no way to build one from sequences".
2. **Section mode has an unverified premise.** 113 edits `section` role items that are patterns (`mel = pattern…`, Beginner `use p1 p2 p3 p4`). Whether a role item may be a `seq` name is the spec's own assumption and still unchecked (spec 008 not read). If roles accept patterns only, "drop a sequence from the Sequence Bank onto a role" is impossible and US2 must change. This is the top verification item.
3. **Together scope = 113 All Channels, extended.** 113 already defines the window as the tethered block or section span, ghost repeat passes for shorter patterns, tail markers for unequal lengths (015), `:rev` / `:rot` read-only, `:oct` editable with a pitch-offset notice, and click-row-to-edit. Decision 4 now keeps that window instead of my first-pass "edited pattern's length". "Ghost" also already means two things (linked same-name block on the grid, repeat pass in the slice); the spec should use two words.
4. **Play scopes mostly exist (105, 014).** Tracker Play / Loop is "This pattern" and Slice (087) is "Everything in the window". What is new is edits applying while looping. 014 loops a slice of a resolved snapshot, and 105 says tracker writes arm hot-reload. Whether a looping audition or Slice picks up edits is unknown; FR-012 may be real new work.
5. **Per-note volume is confirmed impossible.** 105 lists a per-cell volume column as a non-goal because the language has none, and the mixer spec locks the Game Boy fader for lack of a volume register.
6. **Effects are shared like patterns.** A note may reference a named effect (`<name>`), used by many notes. A knob bar edit must either write an inline expression for that note or prompt "this note only / all ×N", as 113 does for patterns. The existing write path is the `setEffect` command (105 FR-008), so no new syntax. 105 FR-013 puts effect editing in a modal popup; 117 amends that.
7. **Knob bar overlaps the Instrument Editor modal (103, 099).** Instrument pages should reuse its writeback (write-valid-only, undoable) and take knob labels from the chip's editor schema, which keeps plugins isolated. Live off means draft until Apply, so decide whether knobs obey that.
8. **Shortcuts already taken (116, 103, 105, 100):** F4 (toggle mode), F11 and Shift+F11, Ctrl/Cmd+Alt+1/2, Ctrl/Cmd+Alt+I, Ctrl/Cmd+Shift+T and Ctrl/Cmd+Shift+M, Ctrl/Cmd+wheel zoom, and the font-zoom keys. 116 chose function keys because Ctrl+Alt letters misfire on AltGr layouts. On the ruler, Alt means step snap (014); my copy modifier (Ctrl on Windows, Option on Mac) is only for blocks.
9. **Layout is a single vertical column (116).** Transport, Pattern Grid, Tracker (docked, resizable), mixer (bottom, collapsible to a VU strip). Vertical space is the scarce resource at 1024 px, so a left drawer that pushes horizontally is still right, and the knob bar should attach to the step editor rather than add a row. Collapsing the mixer when the step editor is enlarged is already supported.
10. **Auto-follow (100).** Auto zoom and Fit already exist; scroll-only follow keeps the user's zoom, as decision 7 proposes. Zoom resets to Auto on file load.
11. **Naming.** The non-visual mode is "Code", not "Text" (116 renamed it); fixed above.

## Conflicts with existing contracts and spec 117 itself

1. **Per-note volume knob (spec US6 independent test) versus FR-002 and 005 D5.** The spec's test has a volume knob changing "that note". FM-1 005 D5 records that note/sequence-level `:vol(n)` is rejected by `beatbax verify`, so only instrument volume can change. Options: (a) make the volume knob an *instrument* control, labelled with its use count; (b) check whether another existing form (for example an `inst(name)` override or a different instrument per note) expresses it; (c) drop volume from the note page. Second pass: no other form exists (105, mixer spec), so only (a) is supported today. Recommend (a).
2. **Page order.** `ui.md` and 005 D1 put Pattern before Sequence (Song → Pattern → Sequence → Instrument → Mix). Level-of-detail order, as LSDJ and the desktop flow (arrange, then edit a pattern, then the sound) would be Song → Sequence → Pattern → Instrument → Mix. Changing it amends a completed spec and a global contract. Author decision.
3. **FM-1 Song screen meaning.** Today it is a lane overview with playhead; Section mode needs section buttons and form editing there. Amend `ui.md` alongside the vocabulary document (FR-015).
4. **Where the shared vocabulary lives.** Spec 117 is in the BeatBax repo, the FM-1 contracts are in the FM-1 repo. Pick one home and link from the other so both sides cite the same file.

5. **Knob bar versus Instrument Editor Live / Apply (099, 103).** Instrument knobs written immediately contradict Live off, where edits stay a draft until Apply. Decide: knobs always write (like the tracker), or they follow the Live setting.
6. **Amendments 117 must declare:** 105 FR-013 (effects in a modal popup), 113 / 105 block grips (already in FR-007), 113 FR-005 (strip to drawer, already in FR-004), and 116's availability table (new drawer, knob bar).

## Verified in the repo (2026-12-07)

These close the *verify* items from the first two passes.

1. **Section roles accept sequence names.** Spec 008 says Beginner `use` takes bare sequence names and role values are sequence item lists, which become generated `<section>_<role>` sequences. Expansion tries a pattern name first, then a sequence name, which it expands recursively (`packages/engine/src/sequences/expand.ts`). Dropping a sequence onto a role needs no new syntax.
2. **A `seq` item may name another `seq` in the engine**, with cycles skipped and warned (`packages/engine/tests/sequence-expand.test.ts`). No shipped spec or language doc states this yet, so 117 documents it (tasks T003) before any feature relies on it.
3. **A leading sustain continues the previous pattern's note.** Sequence expansion flattens patterns per channel, and playback counts sustains after a note regardless of pattern boundaries; sustains after a rest stay silent (105). A sustain-only pattern can therefore sound, which confirms that only all-rest patterns count as silence.
4. **Live edits while looping.** Tracker and CodeLens pattern and sequence loops re-parse on every pass, so edits are heard on the next pass (`packages/app-core/src/editor/codelens-preview.ts`). Section focus replays the slice after each successful parse (`apps/desktop/src/renderer/src/lib/section-focus-controller.ts`). Whole-song playback and Pattern Grid loop ranges replay a resolved snapshot unless transport Live is on (off by default). "Everything in the window" picking up edits is therefore new work for loop ranges.
5. **Instrument Editor Live edit defaults to on** and is remembered (099); with Live off, edits are a draft until Apply.
6. **No shared vocabulary document exists** in this repo, and `docs/ui/controls-matrix.md` is not here (it is an FM-1 repo document).

## Author decisions (2026-12-07)

- **Decisions 1 to 12:** accepted as proposed below.
- **Decision 13 (keyboard map):** core keys accepted; page, drawer, scope and play shortcuts are fixed in the mockup review.
- **Conflict 1 (per-note volume):** option (c). Volume is removed from note knob pages; it stays an instrument control on the SOUND page, labelled with its use count.
- **Conflict 2 (page order):** Song → Sequence → Pattern → Instrument → Mix. This amends FM-1 `ui.md` and FM-1 spec 005 D1.
- **Conflict 3 (FM-1 Song screen):** becomes the section and form builder; amended alongside conflict 2.
- **Conflict 4 (vocabulary home):** `specs/global/ui-vocabulary.md` in the BeatBax repo; the FM-1 repo links to it.
- **Conflict 5 (knobs versus Live / Apply):** instrument knobs follow the Instrument Editor Live setting; with Live off they edit a draft until Apply. Note and effect knobs write immediately, like the tracker.
- **Nested sequences:** document `seq` items naming other sequences in the language spec and grammar doc before Sequence Bank grouping ships.

## Decision

Each row closes one open question in [spec.md](spec.md#resolved-decisions). All rows were accepted on 2026-12-07; the status column records the outcome.

| # | Open question | Proposed answer | Status |
|---|---------------|-----------------|--------|
| 1 | Names | Pages named Song, Sequence, Pattern, Instrument, Mix (FM-1 vocabulary), in that order; retire "Sequence mode / Section mode". Banks are a drawer. | accepted; order per conflict 2 |
| 2 | Section mode on classic songs | Explain and offer to create the first (empty) section; never convert silently; a "convert seq song to sections" action is out of scope for 117. | accepted |
| 3 | Sequence Bank contents | Include generated `<section>_<role>` sequences, read-only and tagged generated (the 003 notes show they exist). Add **Group into sequence** from a multi-selection. | accepted; nested `seq` documented first |
| 4 | Together with different lengths | Keep 113's window (tethered block or section span) and ghost-repeat rule; add a visible "continues" marker where a longer pattern is cut off, a loop-restart marker, and an optional Cycle window (LCM, capped). Only the first pass of the selected pattern is editable; `:rev` / `:rot` rows stay read-only. | accepted (113 baseline) |
| 5 | Live edit timing while looping | Guarantee "heard on the next pass at the latest"; aim for "next time that step is reached". Pattern loops already re-parse per pass; window loops over a Pattern Grid range need new work. | accepted (verified) |
| 6 | Silence | Dim and keep visible, never hide; show length; only all-rest patterns are silence. Sustain-only patterns stay normal because a leading sustain continues the previous pattern's note (verified). | accepted |
| 7 | Auto-follow default | On, scroll only. Fit would change zoom unexpectedly (100 pattern-grid zoom). Never fights a manual scroll in progress. | accepted |
| 8 | Drawer placement | Left, push at 1280 px and wider, auto-closing overlay below. | accepted; test in mockups |
| 9 | Effects attach to | To the **note** (only expressible form, FR-002). A per-step FX lane may be a *view* of note effects but writes to the note token. | accepted |
| 10 | Fixed 16-step cells | Cells shown in **pages of 16**; pattern length stays variable. Desktop wraps in rows of 16; FM-1 pages through `ceil(len / 16)`. A 4-step pattern shows 4 live cells and ghost repeats. | accepted |
| 11 | Knob bar | Four-knob pages with tabs per the Q5 table, without volume on note pages; more than four = more pages, not more knobs. Labels come from the chip editor schema (103); writes reuse `setEffect` and instrument writeback; shared named effects prompt "this note / all ×N"; instrument knobs follow Live / Apply. | accepted; conflicts 1, 5 |
| 12 | FM-1 button map | As in Q6: SEQ cycles pages, ENV/LFO/ARP/FX pick knob pages, EDIT held = context menu, SELECT/CURSOR = pick-up and move. | accepted |
| 13 | Keyboard map | Delete, Ctrl/Cmd+D duplicate, Ctrl/Cmd+C/V, Ctrl/Option-drag copy, Shift/Ctrl select, arrows move selection. Page, drawer and play shortcuts to be settled in the mockup review; all scoped to Visual Mode. Must avoid F4, F11, Shift+F11, Ctrl/Cmd+Alt+1/2, Ctrl/Cmd+Alt+I, Ctrl/Cmd+Shift+T/M, font-zoom keys and Ctrl/Cmd+wheel; prefer function keys to Ctrl+Alt letters (AltGr). | core keys accepted; rest in mockup review |

## Alternatives rejected

- **Add an LSDJ-style Chain level between sequences and patterns.** BeatBax already has `seq` and `section`/`form`; a third arrangement level would duplicate them and add no syntax-backed meaning.
- **Piano roll as the primary view.** Non-goal in the issue and spec; also hides the combination view that trackers lack.
- **Per-step FX lane that stores effects on the step.** Needs syntax that does not exist (FR-002).
- **Hide rest-only blocks.** Breaks alignment between lanes and makes blocks hard to select (LSDJ padding evidence).
- **LCM window as the default.** Can explode for coprime lengths and invites the master-length confusion seen on Elektron boxes.
- **Overlay drawer everywhere.** Covers the drop targets it is meant to feed.
- **Replace-on-drop as the default.** Ableton does it, but silently replacing a reference loses placement; insert with an explicit replace action is safer.
- **Fixed 16-step patterns.** Hardware-familiar but contradicts variable BeatBax pattern length; paging gives the same hardware feel without changing the model.
- **Copying Felucca's page map.** Felucca is only the HAL; BeatBax's page order is its own contract. Felucca's tap/hold/latch conventions are reused as conventions only.
- **Showing Visual and Code side by side** (issue #287 alternatives). Rejected there; not revisited.

## Emulator check (T001a, 2026-12-08)

`beatbax-fm1-composer` was run in the Felucca panel emulator (window title reports 1.00× real time, 240 MHz). The capture is the panel window, including the Song LCD for an empty song. It is not a stored native 240 × 240 crop, and it is not a hardware sign-off.

The LCD matches the character-row and K1–K4 rules in [`specs/global/ui-vocabulary.md`](../../global/ui-vocabulary.md):

- Rows clip. The empty-channel line is drawn as `CHANNEL HAS NO SEQUENC`.
- The header is a blue bar: `SONG` on the left, transport `0+0 STOP` on the right. Mockup 08 had used the letter `O` in `O+0 STOP`; the firmware uses a zero, and the mockup was corrected.
- The cursor is a full-width yellow bar on the current channel, which is the vocabulary's yellow `0xFFE0`, not Desktop's white outline.
- K1–K4 are four text rows, label on the left and value on the right: `TEMPO 149`, `STEPS/BAR 16`, `CHANNEL CH 1`, `INSTRUMENT -`. The rotary knobs labelled `KNOB1`–`KNOB4` are the panel skin.
- The footer is `HOLD HOME FOR HELP`.

The current Song screen is a four-channel list (`(NONE)` and the empty-sequence message). It does not draw step cells, per-channel hues, or bar and shade glyphs. Those are not a gap in this check. Mockups 07 and 08 remain the proposed amended screens, and FM-1 feature 012 owns their emulator and hardware validation.

The panel skin also shows `SCL`, `OCT−` / `OCT+`, `SAVE`, `REC`, `GLO`, `MASTER`, `PRESETS`, and `ALGORITHM`. This check assigns them no new composition job.

## Open items for the author

1. ~~Verify section roles naming a `seq`, leading sustain across boundaries, and live edits while looping.~~ Done; see [Verified in the repo](#verified-in-the-repo-2026-12-07).
2. ~~Re-check Q2, Q3 and decision 5 against 087.~~ Done; decision 5 updated.
3. Read the FM-1 repo's `docs/ui/controls-matrix.md` and existing composer screens before drawing FM-1 mockups. Open.
4. ~~Decide conflicts 2 to 4.~~ Done; see [Author decisions](#author-decisions-2026-12-07).
5. ~~Mockups (tasks T001) and the current-composer emulator check (T001a).~~ First set produced; see [Mockups to produce](#mockups-to-produce). The Song-screen check is in [Emulator check](#emulator-check-t001a-2026-12-08).

## Sources

- [S1] Issue #287: https://github.com/kadraman/beatbax/issues/287
- [S2] LSDJ manual excerpt (screen map): https://www.scribd.com/doc/3519167/LSDJ
- [S3] Making Music On A Game Boy With LSDj: https://synthtopia.com/?p=70755
- [S4] M8 notes and first-song tutorial: https://cs.uwaterloo.ca/~plragde/flaneries/TM8C/forlatex.pdf , https://cs.uwaterloo.ca/~plragde/flaneries/TM8C/A_first_song.html ; M8 side-by-side tracks question (anecdotal): https://www.elektronauts.com/t/m8-tracker/125103?page=223
- [S5] LSDJ tutorial (independent phrases): https://www.scribd.com/document/855584001/lsdj-tutorial
- [S6] hUGETracker manual: https://superdisk.github.io/hUGETracker/print.html , https://superdisk.github.io/hUGETracker/hUGETracker/tracker-grid.html , https://gbstudiocentral.com/?p=4003
- [S7] Tracker developer post on order-list style (anecdotal): https://www.patreon.com/posts/11950968
- [S8] Elektron Digitakt and Octatrack scale/length: https://manualslib.com/manual/2166470/Elektron-Digitakt.html?page=34 , https://manualslib.com/manual/1309767/Elektron-Octatrack-Mkii.html?page=77 ; forum (anecdotal): https://stage2.elektronauts.com/t/issue-track-length-digitakt/153585 , https://www.elektronauts.com/t/digitakt-1-11-bug-reports/96849/129
- [S9] Elektron Syntakt scale menu: https://manualshive.com/en/manual/elektron/syntakt/2386793?page=40
- [S10] Volca Beats active step / step jump: https://en.wikipedia.org/wiki/Volca_Beats
- [S11] Ableton: https://sleepfreaks-dtm.com/en/arrange-view-live/clip-edit-live/ ; [S11b] https://github.com/ryangavin/better-session-view/wiki/Moving-clips ; [S11c] https://www.ableton.com/en/live-manual/11/clip-view/ ; [S11d] https://www.soundonsound.com/techniques/ableton-live-session-arrangement-views?amp ; Session View manual: https://www.ableton.com/ja/manual/session-view
- [S12] Bitwig 6.0 release notes (alias clips): https://downloads.bitwig.com/6.0/Release-Notes-6.0.pdf
- [S13] Roland MC-505 FAQ and RPS: https://www.sweetwater.com/sweetcare/articles/roland-groovebox-mc505-frequently-asked-questions-faq/ , https://www.sweetwater.com/sweetcare/articles/copying-rps-phrases-roland-mc505/ ; MC-307 and MC-505 reviews: https://www.soundonsound.com/reviews/roland-mc307-groovebox , https://www.soundonsound.com/node/4924913 ; Roland S-1 step editing: https://static.roland.com/manuals/s-1_manual_v102/eng/87295007.html
- [S14] Felucca wiki and controls: https://github.com/hugelton/Felucca/wiki , https://github.com/hugelton/Felucca/wiki/Controls ; [S14b] FM-1 emulator: https://github.com/joakimeriksson/fm1-emu/wiki
- [S15] GB Studio music editor (hUGE): https://gbstudio.dev/docs/assets/music/music-huge
- [S16] Pattern-language polymeter example (general precedent only): https://nimbus-docs.pages.dev/dsl/seq
- Repo documents: `specs/complete/117-visual-composition-workspace/spec.md`; FM-1 `specs/global/ui.md`, `hardware.md`; `specs/complete/005-graphical-composer/spec.md`; `specs/complete/003-gameboy-renderer/research.md`; `specs/complete/002-bax-round-trip/spec.md`; `specs/complete/008-effect-parity/spec.md`.
