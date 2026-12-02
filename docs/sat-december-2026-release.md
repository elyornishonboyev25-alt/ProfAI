# December 2026 SAT collection

The catalog adds **December Prediction 1, 2 and 3** (mock IDs 41–43) and **Full Mock 41 through Full Mock 85** (internal mock IDs 44–88), using the existing SAT setup, runner, review, cards and account storage. The original 40 adaptive papers and historical review definitions remain available.

Each fixed challenge has 27 + 27 Reading and Writing questions and 22 + 22 Math questions. Module times are 32 + 32 + 35 + 35 minutes, with the existing scheduled break. English follows the catalog’s skill sequence; Math follows an increasing editorial difficulty order. Math Module 2 questions 19–22 come from the supplied Hardest Math Parts 1 and 2. The three predictions have separate final-question sets rated 9 or 10 in the manually authored solution ledger.

These are independent practice predictions. Difficulty labels and ordering are editorial judgments, not a calibrated claim that every paper is harder than a particular official Bluebook test. They use fixed advanced second modules rather than adaptive routing.

## Source accounting

- 2456 extracted question occurrences, including 355 supplied College Board questions; answer PDFs add no questions.
- Two June Math pages (169 and 173) continue the preceding question and do not add questions.
- 19 source occurrences are withheld: 18 missing necessary original figures/tables in November Versions 1 and 2, plus June Math 179, whose printed radical and answer are inconsistent for unspecified n.
- 2435 usable occurrences resolve to **2430 published source questions**, after five canonical overlaps.
- Every published source occurs in an ordinary challenge. Source families do not repeat within a paper. Questions can recur across different papers; **48 is not a count of disjoint 98-question sets**.

`src/data/sat/december2026SourceAudit.json` accounts for every extracted occurrence and records withheld sources and declared source corrections. Manual answer/explanation ledgers are stored in the four `december*Solutions.json` files. Some malformed source wording, choices and keys have been corrected; the collection does not claim literal preservation of those defective passages.

Original diagrams and graphs are cropped from supplied material and copied to content-addressed assets. Reviewed text and numeric tables use semantic HTML with the source values. No AI-generated figures are used. Formula typography uses the existing SATRichText component. No question content was sent to Gemini or another external authoring service. Vocabulary reuses the local reviewed vocabulary bank, with zero generated modules.

## Presentation refresh

Raster passages/stems have been transcribed to selectable text and native MathML: all 146 supplied grammar items, 392 March Reading and Writing items, 210 Hardest Math items, 150 November Math items, and six November table passages. Only actual original graphs/diagrams remain as source images. The two June answer-table sets now use HTML tables. All note questions use semantic bullet lists. Reviewed punctuation, complex notation and table values live in `decemberTextTranscriptions.json`.

MathML retains its native formatting context and visible overflow; exceptionally wide expressions fit their container without nested scrollbars. The same typography applies to mocks, practice, explanations and saved review. Saved December papers refresh presentation by stable source ID only when their kind, answer key and choice keys agree; their module order, IDs, timing and learner answers stay intact.

Use `python scripts/repair-dsatuz-presentation.py` to refresh presentation from supplied local PDFs and the reviewed ledger without reallocating published papers. It uses source line identity for tall fractions/roots and local SATRichText rendering, with no external model calls. Run `npm run test:sat-presentation` and the complete content browser check after a refresh. Do not use `--allocate` on a published collection to make a typography correction.

## Recommendation

The existing notice styling is reused for authenticated new and existing users, independently of account creation date. The campaign runs from December 1, 2026 at 00:00 through December 5 at 23:59:59 in Asia/Tashkent. Dismissal is account-specific. It waits for active dialogs/typing and stays out of exams, onboarding and other focused flows.

## Withheld source occurrences

| Source ID | Reason |
| --- | --- |
| november-1-1-2-easy-16 | Required original graph, diagram, or table is absent from the supplied November PDF; a similar variant cannot verify it. |
| november-1-2-1-baseline-7 | Required original graph, diagram, or table is absent from the supplied November PDF; a similar variant cannot verify it. |
| november-1-2-2-easy-1 | Required original graph, diagram, or table is absent from the supplied November PDF; a similar variant cannot verify it. |
| november-1-2-2-easy-2 | Required original graph, diagram, or table is absent from the supplied November PDF; a similar variant cannot verify it. |
| november-1-2-2-easy-7 | Required original graph, diagram, or table is absent from the supplied November PDF; a similar variant cannot verify it. |
| november-1-2-2-easy-10 | Required original graph, diagram, or table is absent from the supplied November PDF; a similar variant cannot verify it. |
| november-1-2-2-easy-13 | Required original graph, diagram, or table is absent from the supplied November PDF; a similar variant cannot verify it. |
| november-1-2-2-easy-16 | Required original graph, diagram, or table is absent from the supplied November PDF; a similar variant cannot verify it. |
| november-1-2-2-hard-7 | Required original graph, diagram, or table is absent from the supplied November PDF; a similar variant cannot verify it. |
| november-1-2-2-hard-10 | Required original graph, diagram, or table is absent from the supplied November PDF; a similar variant cannot verify it. |
| november-1-2-2-hard-17 | Required original graph, diagram, or table is absent from the supplied November PDF; a similar variant cannot verify it. |
| november-2-1-2-easy-13 | Required original graph, diagram, or table is absent from the supplied November PDF; a similar variant cannot verify it. |
| november-2-2-1-baseline-12 | Required original graph, diagram, or table is absent from the supplied November PDF; a similar variant cannot verify it. |
| november-2-2-2-easy-1 | Required original graph, diagram, or table is absent from the supplied November PDF; a similar variant cannot verify it. |
| november-2-2-2-easy-2 | Required original graph, diagram, or table is absent from the supplied November PDF; a similar variant cannot verify it. |
| november-2-2-2-easy-18 | Required original graph, diagram, or table is absent from the supplied November PDF; a similar variant cannot verify it. |
| november-2-2-2-hard-3 | Required original graph, diagram, or table is absent from the supplied November PDF; a similar variant cannot verify it. |
| november-2-2-2-hard-17 | Required original graph, diagram, or table is absent from the supplied November PDF; a similar variant cannot verify it. |
| june-math-179 | Printed cube-root equation and supplied answer do not determine a valid unique answer for unspecified positive integer n. |

## Verification and regeneration

- `npm run test:sat-december`: allocation, timing, all source references/assets, source accounting, family uniqueness, answer grading, section/review compatibility and campaign boundary/UI checks.
- `python scripts/test-sat-december-browser.py`: actual catalog, notification, setup, runner, original-image zoom, persistence and desktop/mobile flows; local synthetic account only.
- `python scripts/test-sat-december-content-browser.py`: all 2430 source questions and explanations rendered on desktop/mobile, with source figures, formula choices and review components.
- `npm run build`: complete repository validation, local vocabulary synchronization, TypeScript and production bundle.

For source regeneration, first run the source inventory/import and exact-match audit scripts with the supplied PDFs available. `python scripts/build-dsatuz-december.py --allocate` uses the reviewed ledgers, renders source assets, freezes allocation and writes source accounting. This is an explicit authoring operation; normal application builds never rerun allocation. Do not alter published order/keys in place after learners have saved attempts; version a subsequent release instead.
