# Development environment setup

Gotchas hit on fresh machines (especially WSL) when running the desktop app or the full test suite. If `npm install`, `npm run desktop:dev`, or `npm test` fails in a way that looks environmental, check here first.

## `Error: Electron uninstall` from `npm run desktop:dev`

`electron-vite` throws `Error: Electron uninstall` when `node_modules/electron/path.txt` or the binary under `node_modules/electron/dist/` is missing — i.e. the `electron` package's postinstall download never completed (interrupted install, `--ignore-scripts`, pruned `~/.cache/electron`).

```bash
npm rebuild electron            # re-runs the postinstall download
ls node_modules/electron/path.txt   # must exist and contain "electron" (linux) / "electron.exe" (win)
```

If the install script exits 0 but `path.txt` still isn't written, extract the cached zip manually:

```bash
python3 -c "import zipfile,glob; zipfile.ZipFile(glob.glob('/home/*/.cache/electron/*/electron-v*-linux-x64.zip')[0]).extractall('node_modules/electron/dist')"
printf 'electron' > node_modules/electron/path.txt
chmod +x node_modules/electron/dist/electron
```

## Parity tests need a Playwright browser

`packages/engine/tests/parity.*.test.ts` launch headless Chromium via Playwright to render songs through a real `OfflineAudioContext`. On a fresh machine the browser binary is missing and the capture script exits non-zero, failing the suite with `Expected: 0, Received: 1`:

```bash
npx playwright install chromium
# on a fresh WSL/Ubuntu distro, also install the system libraries:
sudo npx playwright install-deps chromium
```

## No sound from the desktop app under WSL

WSLg provides a PulseAudio server at `/mnt/wslg/PulseServer` (exposed as `PULSE_SERVER=unix:/mnt/wslg/PulseServer`), which forwards audio to Windows. Chromium only uses it if the PulseAudio **client** library is installed; without it, Chromium falls back to ALSA, and WSL has no sound card — so the app plays silently even though the in-app debug overlay shows a running context and active channels.

```bash
sudo apt install libpulse0 pulseaudio-utils
pactl info        # should show the WSLg server, not "Connection refused"
# fully restart the app afterwards — Chromium probes the audio backend at startup
```

Also check the **Windows Volume Mixer**: the WSL stream appears there as its own app and can be muted independently, and the Windows output device must be the one you're listening on.

Note that the CLI's `--play` (and the `wav2dmc --play` integration test) goes through node-speaker/mpg123 → ALSA, which hard-aborts in WSL even with WSLg audio working (no ALSA card exists). Tests that need real audio output detect this via `/proc/asound/cards` and skip on WSL and headless CI; the desktop app is unaffected because Chromium renders through PulseAudio.

In-app, **Settings → Advanced → Show debug overlay** shows the `AudioContext` state, current time, master gain, and per-channel levels — if those look healthy (state `running`, time advancing, gain 1.00, channels showing signal), the problem is OS-side, not in the app.

## `git push` rejected with GH007 (email privacy)

GitHub blocks pushes whose commits carry an email address that isn't public on your account. Fix locally by using the noreply address for this repo:

```bash
git config user.email "<github-username>@users.noreply.github.com"
git commit --amend --no-edit --reset-author   # for an unpushed commit
```

or disable "Block command line pushes that expose my email" at https://github.com/settings/emails.
