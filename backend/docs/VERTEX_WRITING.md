# Haiku 5.5 for IELTS Writing

Writing can use `claude-haiku-5-5` through Google Cloud Vertex AI. A successful
assessment makes one model request per essay: the original criterion bands,
short source-grounded evidence and minimal corrections arrive together.
Full rewritten essays are not generated. There is no corrected-text grading pass or second potential band.
Task 1 and Task 2 are separate essays; a full mock assesses each once.

For direct Anthropic access without Google Cloud billing, use
[Anthropic Writing setup](ANTHROPIC_WRITING.md) instead. If both providers have
credentials, `WRITING_AI_PROVIDER=auto` prefers direct Anthropic. Set
`WRITING_AI_PROVIDER=vertex` to explicitly select this Vertex integration.

The server computes the overall band and rewards, validates every field, and
only applies language corrections quoting the submitted essay exactly. The
review shows the original error struck through in red, an arrow, and the
correction in green. Analysis history retains the original text and corrections.
Existing saved reports with independently scored corrected text remain readable.
New submissions use a single-pass fingerprint including the selected assessor;
exact duplicate submissions within that configuration reuse the same job.

## Google Cloud setup

1. Create or select a project and link an active, paid Cloud Billing account.
   Partner-model usage is billed separately from the standard welcome credit.
2. Enable `aiplatform.googleapis.com`.
3. In Model Garden, open **Claude Haiku 5.5**, accept its terms and enable it
   for this project. Model access is project-specific.
4. Give the backend's service account the **Vertex AI User / Agent Platform User**
   role (`roles/aiplatform.user`) in the project. Model enablement may require
   additional Marketplace permissions for the person performing step 3.
5. Configure backend authentication and the settings below, then redeploy.

| Backend setting | Value |
| --- | --- |
| `VERTEX_WRITING_PROJECT_ID` | The Google Cloud project ID. Enables Vertex in auto mode when no Anthropic key is set. |
| `VERTEX_WRITING_LOCATION` | `global` (default), `us`, or `eu`. Global uses the global model tariff. |
| `VERTEX_WRITING_CREDENTIALS_JSON` | Optional **secret** containing service-account JSON for hosting outside Google Cloud. |

Without `VERTEX_WRITING_CREDENTIALS_JSON`, the backend uses Application Default
Credentials. On Google Cloud, attach the service account to the running service.
For local development with Google Cloud CLI, run:

```powershell
gcloud auth application-default login
```

ADC also supports `GOOGLE_APPLICATION_CREDENTIALS` pointing to a securely mounted
credential or Workload Identity Federation configuration file. Keep credentials
in backend hosting secrets or a private local file, never in Git or `VITE_`
variables. Do not send private keys in chat.

If using Railway, add the three settings to the **backend** service's Variables
page. Paste service-account JSON only into the secret field there. A live
connection needs actual project access and credentials; adding source code alone
does not enable Google Cloud billing or models.

## Scope and failures

Only `writing_evaluation` selects Haiku. Chat, Speaking, audio and other AI
features retain their existing providers. In auto mode, leaving both the project
ID and Anthropic key empty retains the existing Writing configuration. Once
Haiku is selected, failures do not silently fall back to another assessor.

Structured JSON output and adaptive thinking at `medium` effort are used.
Truncation, refusal and invalid reports cannot become a valid band. The durable
queue preserves answers and reschedules failed jobs; an unsuccessful attempt
may therefore be retried. Authentication, billing and permission problems wait
for configuration. A saved complete checkpoint is reused without regrading.

This integration is not a trained or calibrated IELTS examiner. Assessments are
practice estimates. Before release, compare band agreement and correction
quality against a held-out set of teacher-marked essays. Integration tests use
fixture responses and do not establish real-world grading accuracy.

## Verification

```powershell
npm.cmd --prefix backend run test:vertex-writing
node scripts/test-listening-parts-ui.mjs scripts/tests/assessment-studio-ui.tsx
node scripts/test-writing-sonnet-browser.mjs
```

References:

- [Claude on Vertex AI](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/partner-models/claude/use-claude)
- [Haiku 5.5](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/partner-models/claude/haiku-5-5)
- [Structured outputs](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/partner-models/claude/structured-outputs)
- [Haiku 5.5 migration](https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide)
