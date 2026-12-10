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
this pool. Live voice setup also skips rejected keys on subsequent connections.
Cooldown state is shared within one backend process and resets on restart; it
is not shared across replicas. An existing live WebSocket cannot change its
credential in place. Speaking mock prompts use separate requests and continue
with reserves without restarting the test. Provider failures can add latency;
availability is not guaranteed when all keys are exhausted or disconnected.

Speaking uses natural AI audio only. The device-voice action is removed. If no
AI voice can play, the current question stays paused with a retry action;
candidate recording never starts before the examiner audio finishes. Existing
audio caching and in-flight deduplication avoid regenerating a repeated prompt.

Use keys from projects with independently available quota. Google applies rate
limits **per project**, so multiple keys in one project do not add capacity.
For sustained traffic, configure billing and sufficient quota on the primary
project; reserves cover failures but cannot provide unlimited use.
See [Google's rate-limit documentation](https://ai.google.dev/gemini-api/docs/rate-limits).

Store keys in Railway Variables or the ignored local backend environment file.
Never add them to the browser, source control or chat. No new credentials are
included in this change; reserves become usable after the owner configures them
and the backend redeploys.

Writing already has a separate Claude integration. When ready, configure
`WRITING_AI_PROVIDER=anthropic` and secret `ANTHROPIC_API_KEY` as described in
[Anthropic Writing setup](ANTHROPIC_WRITING.md). Selecting Claude does not
consume the Speaking Gemini keys. Leave the existing Writing provider active
until the Claude credentials are available.

Validation (no paid API calls):

```powershell
npm.cmd --prefix backend run build
node --test backend/scripts/gemini-key-failover.test.mjs backend/scripts/speaking-audio.test.mjs backend/scripts/gemini-live.test.mjs
npm.cmd run test:speaking-ui
```
