# Direct Claude API for IELTS Writing

Writing can call Anthropic directly using `claude-haiku-5-5`. No Google Cloud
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

New Writing assessments use Claude Haiku 5.5 with medium effort to reduce cost.
Existing Sonnet reports and completed checkpoints keep their original model metadata
and are not automatically regraded. The job fingerprint includes the selected model,
so a newly submitted Haiku assessment cannot reuse a Sonnet job.

The server sends one successful generation request per essay to
`https://api.anthropic.com/v1/messages`, with API version `2026-10-21`, adaptive
thinking, medium effort and structured JSON output. The compact response includes only original criterion bands, short exact-quote evidence and errors.
The model no longer generates full corrected essays, stronger versions, long score explanations,
strengths or improvement lists. Maximum output is 8192 tokens (including provider reasoning),
down from 16384. This is a ceiling, not a fixed charge; actual usage determines cost.
The server calculates the overall band and reconstructs language corrections locally.
Review shows only the original band and answer with red errors and green minimal corrections.
An error's short explanation is available on focus/tap/hover. Legacy saved rewrites and
corrected-text scores remain readable in storage but are hidden in all Writing review surfaces.
Original SVG maps remain available through the compact source-map disclosure.

New assessments use `compact-source-checked-v3`. Each criterion has exact original quotes
and a short descriptor justification; missing evidence, invented quotes and non-half-band
scores reject the report. The rubric requires demonstrated performance, with no target-band
anchoring, blanket subtraction or automatic ceiling on strong work.

Task 1 checks dates, units, comparisons, map locations, retained/replaced/added facilities,
process sequence and proposed versus completed changes. Factual correction overlays require
an exact original quote and `sourceEvidence` copied from the supplied visual context.
Unsupported claims are excluded. Source-grounded contradictions of key features cap Task
Achievement at 5 in line with the descriptor's inaccurate-key-material limitation; local
detail lapses have no fixed cap. Language criteria are assessed independently. Sparse or
ambiguous source data is never treated as candidate error, and reasonable graph estimates
are accepted. The radio/television SVG and assessment context share the same point data.

These changes configure prompts and validate evidence; they do not train model weights.
No available teacher-marked benchmark establishes ±0.5 accuracy or guarantees no overrating.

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
- [Haiku 5.5 migration](https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide)
- [Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)
- [API billing](https://support.claude.com/en/articles/8977456-how-do-i-pay-for-my-claude-api-usage)
