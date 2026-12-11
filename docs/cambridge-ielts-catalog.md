# Cambridge IELTS collection

Status on 12 December 2026: the collection UI and validation are implemented for **Cambridge 11–21**; **0 of 44 Reading papers and 0 of 44 Listening papers have been imported**. The user will supply the PDFs, answer keys and matching recordings. Cambridge 1–10 are excluded from this collection. No book content was downloaded or invented for this change, and no existing paper was removed.

The official [Cambridge IELTS practice-test catalogue](https://www.cambridge.es/en/catalogue/exams/practice-material/practice-tests/ielts) identifies these as authentic practice collections containing four tests per book. An external reproduction is not treated as a verified import source.

## Existing repository inventory

The Reading library has 35 numbered entries: 34 available papers and withdrawn Test 10. The Listening library has 34 entries: 33 available papers and temporarily unavailable Test 17; withdrawn Test 19 is absent. Some existing papers combine parts from different sources. Their existing sequence and IDs are retained while Cambridge content is pending.

`npm run validate:cambridge` reads the current repository catalogue and actual source objects. It reports complete existing duplicates and any old papers replaced by imported Cambridge content. Titles, a shared recording URL, or a single matching part never authorize removal.

## Import contract

Add complete Academic Reading/Listening pairs to `src/data/cambridgeIeltsTests.ts`, using the `CambridgeIeltsPair` type. Each skill includes its source book number, test number, source reference and the complete existing `IELTSTest` structure. Source-check both skills against the same book and test before publishing.

- Stable paper IDs: `cambridge-{book}-test-{test}-reading` and `cambridge-{book}-test-{test}-listening`. Question and section IDs must remain unique and stable.
- Numbering: `(book - 11) * 4 + test`; Cambridge 11/Test 1 is 1, Cambridge 17/Test 1 is 25, Cambridge 21/Test 4 is 44 in both skills.
- Publish both skills together. Reading needs all three passages and 40 numbered answer slots. Listening needs all four parts, ten slots per part, all keys, and a complete recording or four matching local audio tracks.
- Transcribe the supplied tests into the existing exam components. Exclude advertising from the test display. Preserve original wording, question instructions, answer variants, diagrams, and source references. Reproduce maps/small diagrams as inline SVG/code, including saved-attempt review.
- Keep Listening's existing final-track completion and persistent two-minute review countdown. Cambridge imports use the same runner; importing a collection does not change timing.
- Run `npm run test:cambridge`, `npm run validate:reading`, `npm run validate:listening`, the affected paper/layout tests, translation checks and the production build. Check local media files and source keys before adding a pair.

## Catalogue and duplicates

The Cambridge tab appears alongside All Practices, New, Free, In Progress and Completed for Reading/Listening. It shows the 11 books from Cambridge 11 through 21, with four source test positions per book and an actual availability count. Empty positions have no launch button or invented paper. Imported papers use the existing test cards, launch controls, access checks, results and analysis routes. Book labels remain visible next to global test numbers.

Once the first verified pair is supplied, imported Cambridge tests occupy their fixed positions 1–44; existing remaining tests follow from 45 in their prior relative order. Unprovided Cambridge positions are omitted from launchable rows. With no imported pairs, the old numbering remains unchanged. Excluding books 1–10 does not remove the first ten existing site tests.

Duplicate comparison checks the whole paper in order: three Reading passages or four Listening parts, every prompt, option, key and rich/source layout. IDs and explanatory review notes do not establish source identity. Whitespace normalization is allowed; uncertain or differing layouts/keys stay for review. This is deliberately conservative and may miss visually equivalent transcriptions with different markup.

A fully matched old paper disappears only from the new collection's discovery list. Its source object, stable ID, saved attempts and review resolver remain available. A single matching part leaves the entire old paper in place. New Cambridge pairs are also checked against one another to prevent publishing the same whole paper twice.

## Verification

Cambridge unit/UI checks, the existing premium-library and catalogue-results suites, Reading/Listening bank validators, translation checks, TypeScript and the Vite production bundle passed. The existing Listening completion suite also passed, including the final-track-only 120-second countdown and reload/review safeguards. All repository content validators completed successfully before the final TypeScript/bundle checks.

Chrome checks used original synthetic fixtures to exercise 11 book groups, 44 source positions, Cambridge 17/Test 1 → catalogue Test 25, four tests per selected book, progressive loading and the pending-content view at 1440px, 390px and 320px. Both skills had no horizontal page overflow or browser exceptions. These fixtures are not published test content.
