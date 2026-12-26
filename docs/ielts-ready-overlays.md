# Explicit IELTS starts

Opening a test prepares its workspace. It does not start a new attempt's timer, recording or audio. `IeltsReadyOverlay` presents a focused Play/Start action over the original paper and prevents interaction with the background. It supports keyboard navigation, English/Uzbek/Russian copy, mobile layouts and reduced motion.

## Runner behavior

- Listening: standalone tests, selected parts and full mocks wait for Play. A failed playback promise leaves the overlay available to retry. The original audio element and sources remain unchanged. Subsequent playlist tracks continue normally without an extra gate.
- Reading: Start creates the actual deadline and begins active-time accounting. New pending workspaces persist `attemptStarted: false` with no deadline. Reloading a pending workspace remains pending. An already-started exam retains its original deadline.
- Writing: both single tasks and full papers prepare the writing workspace with `awaitingStart: true`. Start begins the selected timer. Untimed practice remains untimed. Full mocks always use their official duration. Drafts and existing deadlines survive reloads.
- Speaking: individual parts wait for Start before preparation time decreases. The examiner runner requests microphone access and starts examiner audio only after Start, including full mocks. Permission failures remain retryable from the ready overlay.

Microphone connection can be cancelled without losing completed sections. The full-mock ready screen preserves access to saved results, and foreground exit confirmations retain their own keyboard focus.

Legacy active sessions retain their existing resume behavior and deadlines. Submitted results and Analyze do not acquire a new start gate. Listening's final-track two-minute answer review, automatic submission and persisted finish deadline are unchanged. Pre-start media events and audio failures cannot begin answer review.

`listening-exam-typography.css` strengthens Listening question text, prompts, answer fields and headings within the paper only. Player controls, Reading typography, diagrams, answer keys and grading remain independent.

## Checks

```sh
npx tsc --noEmit
node scripts/test-listening-parts-ui.mjs scripts/tests/ielts-ready-gates-ui.tsx
node scripts/test-listening-parts-ui.mjs scripts/tests/full-mock-session-ui.tsx
node scripts/test-listening-parts-ui.mjs scripts/tests/full-mock-flow-ui.tsx
node scripts/test-listening-parts-ui.mjs scripts/tests/listening-audio-completion.tsx
node scripts/test-listening-parts-ui.mjs scripts/tests/listening-waveform-player-ui.tsx
node scripts/test-listening-parts-ui.mjs scripts/tests/speaking-ui.tsx
```

Visual QA covers desktop and 390px/320px mobile layouts, real Listening playback, keyboard focus trapping, a blocked microphone, and computed Listening body/heading weights.
