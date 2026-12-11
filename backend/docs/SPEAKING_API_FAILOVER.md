# Speaking API reserves

Set these secret variables on the **Smart-Test-Pro backend** service in Railway:

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Primary key |
| `GEMINI_API_KEY_2` | First reserve key |
| `GEMINI_API_KEY_3` | Second reserve key |

The primary remains first while healthy. On a quota rejection the same request
continues with the next available key and the same voice and model. Exhausted
keys are skipped on subsequent requests until their cooldown ends. Explicit
provider Retry-After hints are honored; without a hint, throttling cools down
for one minute. Zero-quota projects and invalid credentials cool down for one
hour. Model-specific failures do not block other models; invalid credentials
are skipped for every model. Existing optional keys 4 and 5 and comma-separated
key lists also work. Duplicate keys are tried only once.

Examiner audio, transcription, question generation and Speaking assessment use
this pool. Live voice also switches credentials after a quota rejection,
temporary transport failure or provider shutdown notice during a conversation.
It keeps the same browser WebSocket, microphone, reservation and original
deadline, and restores conversation history without replaying the greeting.
Recovery stops after a bounded number of attempts and each negotiation has a
25-second total deadline. The client pauses capture and cancels incomplete
playback while reconnecting; audio spoken during this short pause is not
replayed or fabricated. Permanent invalid requests stay visible.
General Live conversation starts and updates independently of saved IELTS/SAT
attempts. It does not inherit a page's test reference, question position or
unsubmitted Writing draft. Shared voice coaching also skips the account-wide
exam gate; source-specific study tools retain their own access checks.
The browser keeps the Live overlay and its microphone independent of the timed
test flag, including opening Live while a test is active. Closing Live, signing
out and normal microphone cleanup retain their existing behavior.
Cooldown state is shared within one backend process and resets on restart; it
is not shared across replicas. The server replaces the provider WebSocket while
retaining the browser connection. Speaking mock prompts use separate requests
and continue with reserves without restarting the test. Provider failures can add latency;
availability is not guaranteed when all keys are exhausted or disconnected.

Speaking uses natural AI audio only. The device-voice action is removed. If no
AI voice can play, the current question stays paused with a retry action;
candidate recording never starts before the examiner audio finishes. Existing
audio caching and in-flight deduplication avoid regenerating a repeated prompt.
Identical synthesis inputs (text, voice, language, purpose and delivery) share
audio across learners for 30 minutes, with a 16 MiB / 128-entry memory bound.
Student recordings, transcripts and assessment reports are never shared by this cache.

Use keys from projects with independently available quota. Google applies rate
limits **per project**, so multiple keys in one project do not add capacity.
For sustained traffic, configure billing and sufficient quota on the primary
project; reserves cover failures but cannot provide unlimited use.
See [Google's rate-limit documentation](https://ai.google.dev/gemini-api/docs/rate-limits).

Store keys in Railway Variables or the ignored local backend environment file.
Never add them to the browser, source control or chat. No new credentials are
included in this change; reserves become usable after the owner configures them
and the backend redeploys.

Writing provider configuration is a separate rollout from Speaking.

## Speaking assessment model

To explicitly use a model available on the free tier for Speaking only, set:

| Variable | Value |
| --- | --- |
| `GEMINI_SPEAKING_MODELS` | `gemini-3.5-flash-lite` |
| `GEMINI_SPEAKING_ASSESSMENT_MODEL` | `gemini-3.5-flash-lite` |
| `GEMINI_SPEAKING_ASSESSMENT_FALLBACK_MODELS` | empty |

Verify availability and audio assessment with the actual project keys before
activation. Free-tier capacity is limited and can change. This selection covers
audio grading, transcript-only feedback and Speaking rewrites. The separate
Speaking model list covers mock transcription, examiner questions and answer
analysis, avoiding older models that new projects cannot access. Writing, Nova
chat/transcription, examiner voice and Live retain their existing models.
Omitting the Speaking settings retains the original shared selections.
Check [Google's current pricing and availability](https://ai.google.dev/gemini-api/docs/pricing).

The selected model receives every submitted recording and the same rubric,
evidence validation and server-computed bands. The returned assessment records
the model that answered. Structured response schemas require numeric target
bands, candidate-indexed feedback and the coaching object before validation.
No failed request is converted into a fabricated band.
Scoring retains high reasoning. Transcription, examiner follow-ups, answer
analysis and unscored coaching rewrites use low reasoning to fit their separate
deadlines; they never change the validated score. All configured keys are tried
for the selected model. Add a fallback model only after verifying its audio
support, quota and response latency with the actual keys.
Fixture tests establish routing and validation, not agreement with human IELTS
examiners; validate scoring quality separately with teacher-marked recordings.

Validation (no paid API calls):

```powershell
npm.cmd --prefix backend run build
node --test backend/scripts/gemini-key-failover.test.mjs backend/scripts/speaking-audio.test.mjs backend/scripts/gemini-live.test.mjs backend/scripts/speaking-model-selection.test.mjs backend/scripts/ielts-assessment.test.mjs
npm.cmd run test:speaking-ui
```
