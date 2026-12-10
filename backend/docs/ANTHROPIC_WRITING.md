# Direct Claude API for IELTS Writing

Writing can call Anthropic directly using `claude-sonnet-5-5`. No Google Cloud
project, Google billing account or AWS account is needed for this path.

## Activate the backend

1. Create an account at [Claude Console](https://platform.claude.com/).
2. In **Billing > Buy credits**, review the displayed purchase minimum and add
   API credit. This integration does not buy credit or turn on auto-reload.
3. Create an API key in the Console's API keys page.
4. Add these settings to the **backend** hosting service (Railway Variables when
   using Railway), then redeploy that service:

| Setting | Value |
| --- | --- |
| `WRITING_AI_PROVIDER` | `anthropic` |
| `ANTHROPIC_API_KEY` | The secret API key created in Claude Console |

Keep the key in the hosting provider's secret store. For local development,
use the ignored `backend/.env`. Never use `VITE_ANTHROPIC_API_KEY`, put a key
in frontend code, commit it to Git, or send it in chat. No actual credential is
included in this change. Selecting `anthropic` without a key leaves Writing
jobs waiting for configuration; it does not grade them with a fallback.

## Behavior

The server sends one successful generation request per essay to
`https://api.anthropic.com/v1/messages`, with API version `2026-10-21`, adaptive
thinking, high effort and structured JSON output. The response includes the
original criterion bands, reasons, corrections and a coaching rewrite. The
server validates the report, calculates the overall band and only applies
corrections quoting the original essay. Review shows red struck-through errors
followed by green corrections. The API does not modify Claude's model weights.

New assessments use `evidence-checked-v2`. Each of the four criteria includes
1-3 exact quotes from the original response and a specific practice step, shown
under **Band evidence** and preserved in saved analysis. A missing criterion,
invented quote or score outside half-band increments rejects the whole report;
the server never repairs an invalid score by rounding it into a plausible band.
The prompt checks task coverage, source fidelity, progression, vocabulary and
grammar independently, accepts legitimate English variants, and distinguishes
actual errors from optional stylistic edits. These are prompt and validation
improvements, not model training or proof of examiner agreement.

Task 1 and Task 2 each receive their own assessment; a full Writing mock assesses
both essays. A complete checkpoint resumes without another inference request.
Failures can be retried by the durable queue, so one successful assessment does
not guarantee only one billable attempt. Authentication, permission, invalid
request, unavailable model and billing errors wait for configuration. Throttling
uses Retry-After. Provider bodies and credentials are never returned to clients
or stored in the usage ledger. The ledger records `anthropic`, model, counts and
allowlisted status codes.

Invalid, empty, truncated or refused reports stop automatic processing after
three attempts with `REVIEW_REQUIRED`. The original answer stays saved, the
client reports verification failure, and an explicit resubmission resumes the
same job. Reloads and deployments do not restart these stopped jobs. Ordinary
capacity errors retain their existing backoff. A new rubric fingerprint keeps
new submissions separate from older reports; existing checkpoints still resume
without a paid regrade.

Chat, Speaking and other features keep their existing provider routing.
`WRITING_AI_PROVIDER=auto` selects direct Anthropic when the key is set, then
Vertex when a project ID is set, then the existing configured assessors.
An explicit Anthropic or Vertex selection never silently falls back. Duplicate
Writing submissions reuse jobs within the same assessor configuration; rotating
the key does not create a different assessment fingerprint.

These are practice estimates, not official IELTS results. Fixture tests verify
integration behavior, not scoring agreement with human examiners. Verify real
grading with a held-out teacher-marked essay set after activation. A live API
check requires an actual key and available credits; code and fixture tests alone
do not activate the service or establish grading quality.

## Verify

```powershell
npm.cmd --prefix backend run test:anthropic-writing
```

References:

- [Messages API](https://platform.claude.com/docs/en/api/messages)
- [API versioning](https://platform.claude.com/docs/en/api/versioning)
- [Sonnet 5.5 migration](https://platform.claude.com/docs/en/models/sonnet-5-5/migration-guide)
- [Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)
- [API billing](https://support.claude.com/en/articles/8977456-how-do-i-pay-for-my-claude-api-usage)
