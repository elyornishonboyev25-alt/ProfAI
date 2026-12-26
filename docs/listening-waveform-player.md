# Listening waveform player

Practice and Analyze use the test's original recording with waveform click/drag and keyboard seeking, pause/resume, five-second skips, playback speed, volume/mute, and whole-track or A–B repeat. The waveform and part label follow the playing recording. Switching recordings clears loop markers. Transcript timestamps clear the loop and retain their existing seek behavior. There is no audio upload control.

Simulation and full mocks show the same player with every playback control disabled. Their native seek, rate and pause restrictions remain enforced. Practice downloads remain restricted to the owner account and each selected part downloads separately; Analyze and exams do not expose downloads.

The existing audio element remains the source of playback events. Loop boundaries and looped end events are intercepted before playlist advancement or answer review. Only the final unlooped test recording starts the persisted two-minute answer-review countdown. Analyze playback and loading failures do not start it. Reading timing is unchanged.

## Waveform assets

`public/waveforms/listening` contains small source assets derived from the catalog's original recordings: 1,536 amplitude samples, source identity, original SHA-256 and duration. The browser fetches these files instead of downloading and decoding entire recordings to draw a waveform. Missing waveform data leaves the seek timeline usable. Assets are cached with a bounded in-memory cache and follow the audio's version query.

Regenerate after changing catalog recordings with Python, NumPy and ffmpeg installed:

```sh
python scripts/generate-listening-waveforms.py --media-cache /path/to/local-originals --force
node scripts/validate-listening-waveforms.mjs
```

Tracked recordings are read from Git. The optional cache uses the catalog paper ID as the filename for connected Jukehost originals. Without `--force`, existing waveform assets are preserved. Include updated waveform source assets when committing changed recordings.

## Verification

```sh
node scripts/validate-listening-waveforms.mjs
node scripts/test-listening-parts-ui.mjs scripts/tests/listening-waveform-player-ui.tsx
node scripts/test-listening-parts-ui.mjs scripts/tests/listening-audio-completion.tsx
node scripts/test-listening-parts-ui.mjs scripts/tests/listening-map-and-modes.tsx
```

The player uses responsive container layouts, visible keyboard focus and reduced-motion support. Check both the narrow Analyze pane and small mobile viewports when adjusting its styles.
