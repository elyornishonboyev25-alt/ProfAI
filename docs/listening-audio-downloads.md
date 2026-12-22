# Listening part downloads

The audio panel exposes separate part downloads only during an active Listening practice for `elyornishonboyev000@gmail.com`. Setup, simulation, full mocks and results/review do not mount the controls. The API independently reads the authenticated user's email from the database, accepts only `mode: practice`, and resolves test/section IDs against its own catalog. Administrator status does not grant access. Switching accounts or leaving the practice cancels the browser request and discards late results.

The API build emits `backend/dist/data/listening-downloads.json` from the current Listening bank. Nine tests already have independent part recordings; the 25 continuous recordings use the source-specific timestamps in `src/data/listeningAudioParts.json`. These timestamps were located from spoken section announcements using local speech recognition, including targeted checks where announcements were missing. They are seconds from the start of each recording, including its introduction. The build rejects missing, unordered or source-mismatched boundaries. Add boundaries when adding a new continuous recording.

The export copies complete audio frames without re-encoding. MP3 parts get updated Xing/Info duration metadata when available. Test 8's source has an `.mp3` URL but contains M4A/AAC; its samples are exported as playable `.aac` files. The original public recordings remain unchanged. Downloads use `private, no-store` caching; the endpoint accepts no caller-provided source URL or time range.

Existing source edits are preserved: Test 10 has no Part 3 announcement, so that boundary precedes the instructions for questions 21–26. Test 22 cuts directly from its opening conversation into the Part 2 instructions at 108.42 seconds. This feature separates the supplied recording; it does not reconstruct missing speech. The existing Test 17 availability restriction remains in effect.

Verification:

```text
npm --prefix backend run build
node --test backend/scripts/listening-downloads.test.mjs
node scripts/test-listening-parts-ui.mjs scripts/tests/listening-downloads-ui.tsx
node scripts/test-listening-parts-ui.mjs scripts/tests/listening-audio-completion.tsx
npx tsc --noEmit
npm run check:i18n
```

Release QA additionally extracted all 136 files and checked decoding and part durations with FFmpeg. Desktop (1440px) and mobile (390px and 320px) checks covered wrapping, keyboard focus, reduced motion, the selected-part flow and account/mode visibility.
