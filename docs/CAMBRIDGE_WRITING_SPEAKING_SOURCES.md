# Cambridge Academic Writing and Speaking sources

The productive-skills library imports four full Writing papers and four full Speaking papers from each supplied complete book: **11, 12, 13, 14, 16, 17, 18, 19 and 21** (36 papers per skill). It does not fabricate material for missing source pages.

`src/data/cambridgeProductivePapers.json` records the original filename, SHA-256, one-based PDF page numbers, complete task/question text, image crop coordinates and image SHA-256 for every paper. Cambridge 12 prints Tests 5–8; these are presented as book slots 1–4 to match the existing Reading/Listening catalog.

## Source gaps

- Cambridge 15: only `@ieltsbank Cambridge-IELTS-15-Test-1.pdf` was available locally; it contains objective-skills material, not the complete Writing/Speaking book.
- Cambridge 20: the supplied `CAMBRIDGE 20 @shohrukhposts.pdf` contains 73 Reading/Listening pages, without Writing/Speaking pages.
- These two book cards truthfully show 0/4 available. Numbering reserves their original positions, so Cambridge 21 starts at 41, consistently with Reading/Listening.
- The publisher's public excerpts for [Cambridge 15](https://assets.cambridge.org/97811087/81619/excerpt/9781108781619_excerpt.pdf) and [Cambridge 20](https://assets.cambridge.org/97810098/14904/excerpt/9781009814904_excerpt.pdf) were checked: they contain introductory pages, without the missing full Writing/Speaking papers. Complete user-provided source pages are still required for these imports.

## Artwork and cleaning

Task 1 artwork is rendered from source PDF pages and cropped, then stored as lossless WebP. No diagram, chart, map, label, symbol or numerical value is redrawn. Image filenames contain their content hash so saved attempts keep their original source image.

A separate pixel comparison rerendered all 36 source PDF pages, applied the recorded crop rectangles (and the documented Cambridge 19 PDF-layer removal), decoded the shipped lossless assets, and confirmed identical RGB pixels for every image.

The Cambridge 12 scan has advertising printed over its artwork. The four diagrams instead use matching original scans from a [cleaner copy of the same book](https://hasanboy.uz/wp-content/uploads/2018/06/Cambridge-Practice-Tests-for-IELTS-12.pdf), with its URL and SHA-256 recorded in each visual's provenance. Redrawn third-party charts were rejected.

Headers, page numbers, instruction text, scan borders and footer advertising are cropped away. Cambridge 19's separate PDF `Artifact / Watermark` layer is removed before rendering. **A pale logo baked into the original Cambridge 19 Test 2, 3 and 4 artwork remains.** Alternate copies inspected had the same logo, were recoloured/redrawn, or did not have sufficient resolution. Removing it by painting over the diagram would risk changing source artwork; a clean original scan is still needed for these three visuals.

## Integration and checks

- Writing uses the existing full 60-minute runner with original Task 1 + Task 2 pairings. Speaking seeds the existing examiner with all four Part 1 questions, the complete cue card, and all six Part 3 questions. It adds no invented follow-up or sample answer.
- Cambridge filtering and the eleven book cards use the same component as Reading/Listening. Display numbers use `(book - 11) * 4 + test`; legacy tests follow at 45 while retaining stored IDs and original full-mock positions.
- Full-paper duplicate checks cover the live Writing/Speaking catalogs. Shared individual tasks in older mixed practice papers do not create a second copy of a complete Cambridge paper.
- Existing curated vocabulary packs keep their source IDs. Cambridge productive papers have no curated vocabulary pack yet, matching the existing policy for Cambridge Reading; old packs are never assigned by display number.
- `node scripts/validate-cambridge-productive.mjs` verifies source records, image hashes, complete parts, stable legacy IDs and numbering.
- `node scripts/test-listening-parts-ui.mjs scripts/tests/cambridge-productive-ui.tsx` checks book filtering, the complete examiner question sequence, original images in resumed Writing tests and source images in saved Analyze/review for every imported book.
