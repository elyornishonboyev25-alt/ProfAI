# Cambridge IELTS 1 Reading

Source: the user's `Cambridge IELTS 1.pdf`, supplied on 2026-12-11.
SHA-256: `f32be97876bbfb40f17c504c866fa2a5376990eed9e35ce706b6bbfb192342fa`.
Page references below use the printed page numbers, rather than the PDF viewer index.
The user explicitly requested adding these as new papers even if older questions overlap.

| New catalog number | Source paper | Reading pages | Answer pages | Answer slots |
| --- | --- | --- | --- | --- |
| 1 | Academic Practice Test 1 | 20–30 | 131–133 | 40 |
| 2 | Academic Practice Test 2 | 40–50 | 135–137 | 41 |
| 3 | Academic Practice Test 3 | 60–71 | 139–141 | 38 |
| 4 | Academic Practice Test 4 | 80–90 | 143–145 | 39 |
| 5 | General Training Reading | 94–104 | 146–148 | 41 |

All 15 sections, all passages and all 199 answer slots are included. Grouped
three-/four-selection questions retain their original numbering and accept
answers in any order. Answer alternatives follow the printed keys; optional
parentheses are expanded into accepted strings rather than displayed as literal
characters the student must type. PDF line wraps, broken words and obvious OCR
punctuation errors are repaired. Tables, summaries, word banks and process
flows retain the source relationships and use the existing exam controls.

The four illustrated question groups use native inline SVG contours traced
from the actual source diagram ink, including its original typography. Only
the numbered answer gaps are cleared for controls. The beehive, Spoken Corpus
diagram, ribbon machine and four iron pictures have inputs or selectors on
the drawing. Their paths and source-relative coordinates are stored in
`src/data/cambridge1ReadingDiagrams.json`; no raster, PDF, external image URL,
canvas or image decoder is used to display them. Small screens scroll the
drawing within its pane. Saved reviews use the same vectors and read-only
controls; correct-answer feedback is below the drawing so it cannot obscure
source labels or arrows.

Stable test IDs are `cambridge-1-reading-1` through `cambridge-1-reading-5`.
Existing test, section and question IDs are unchanged. Previous Reading
catalog entries follow the five new papers, beginning at 6, with presentation
titles updated for the runner and saved reviews. The first old library paper
(`ielts-reading-full-vol1`) is now catalog number 18. Bookmark and attempt
references continue to use their existing IDs.

Every answerable question has an exact matching source quotation. The 194
question objects include two grouped selection objects covering five extra
slots. NOT GIVEN and the glass classification option meaning "not mentioned"
have explicit absence states without fabricated quotations. Evidence remains
searchable and highlighted in Analyze/review and saved attempts.

Original raw totals are preserved in results and classroom synchronization.
Because these early papers contain 38–41 questions, the practice band estimate
normalizes their raw proportions to a 40-mark scale; General Training uses
its separate Reading conversion. This is a practice estimate, not a published
test-specific Cambridge conversion. The general conversion guidance is at
[IELTS scoring in detail](https://ielts.org/take-a-test/your-results/ielts-scoring-in-detail)
and [IDP Reading band scores](https://ieltsidpindia.com/information/ielts-band-scores/reading).
The server validates these five exact original totals and the same score
calculation; other paper validation remains at 40. Complete 38/39/41-question
papers remain full attempts in class analytics and leaderboards.

Validation:

```
npm run test:cambridge1-reading
node scripts/test-reading-ui.mjs
node --test backend/scripts/learning-centers.test.mjs backend/scripts/ielts-standing.test.mjs
```

The Cambridge suite checks every source quotation and answer count, grouped
evidence indices, ordering, legacy IDs, full/partial classification, all raw
scores against the server, on-diagram entry, persistence, reload and saved
review. Browser checks cover all four drawings at desktop and phone widths,
answer bounds, no raster dependencies and no page overflow. Temporary source
extractions and screenshots stay under ignored `tmp/cambridge1`.
