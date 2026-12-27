---
"@beatbax/engine": patch
---

Fix Game Boy AudioParam overlap error during playback (issue #307). When a note is scheduled late, WebAudio clamps event times to currentTime, causing setValueAtTime to land inside a previously scheduled setValueCurveAtTime window and throw NotSupportedError. The catch-block fallbacks in noise.ts and wave.ts (and the bakeProgram path in pulse.ts) now call cancelScheduledValues before re-scheduling and wrap each fallback call in its own try/catch, matching the guard pattern already present in pulse.ts's main path.
