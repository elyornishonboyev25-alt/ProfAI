# Cambridge Academic Writing and Speaking sources

The productive-skills library imports four full Writing papers and four full Speaking papers from every supplied book, **Cambridge 11–21** (44 papers per skill). All eleven book cards have four available tests. Writing and Speaking display numbers run from 1 through 44, consistently with Reading/Listening.

`src/data/cambridgeProductivePapers.json` records the original filename, SHA-256, one-based PDF page numbers, complete task/question text, image crop coordinates and image SHA-256 for every paper. Cambridge 12 prints Tests 5–8; these are presented as book slots 1–4 to match the existing Reading/Listening catalog.

## Cambridge 15 and 20 source completion

- The subsequently supplied `Cambridge IELTS 15 [@cambridgematerials].pdf` contains 145 pages. Its original Writing/Speaking pages are PDF pages 28–30, 49–51, 71–73 and 93–95. These populate tests 17–20.
- The original `CAMBRIDGE 20 @shohrukhposts.pdf` still contains only 73 Reading/Listening pages. The user then supplied the new `CAMBRIDGE IELTS 20 (@REALEXAMIELTS).pdf` (130 pages); its complete Writing/Speaking material populates tests 37–40.
- Cambridge 20 is a reformatted source with some tables, maps and questions split across pages. Source records retain every Writing page and all Speaking pages. Test 1's three population tables and Test 2's two farm maps use unscaled original image panels stacked with white spacing. `visualSource.segments` records each page, crop rectangle and destination position; no chart content is reconstructed. Tests 3 and 4 use single original crops.
- Repeated instructions, answer keys, sample answers, Chinese commentary, channel branding and page borders are excluded. Question text is transcribed from the supplied pages; topic captions group the Speaking questions for the existing interface. Full-paper duplicate checks passed against the live catalogs before the eight additions, and all previous 36 source records and assets remain identical.

## Artwork and cleaning

Task 1 artwork is rendered from source PDF pages and cropped, then stored as lossless WebP. No diagram, chart, map, label, symbol or numerical value is redrawn. Image filenames contain their content hash so saved attempts keep their original source image.

A separate pixel comparison rerendered all 44 source visuals, applied the recorded crop rectangles, unscaled panel positions and documented Cambridge 19 PDF-layer removal, decoded the shipped lossless assets, and confirmed identical RGB pixels for every source image. Cambridge 19's optional display-only correction is described below.

The Cambridge 12 scan has advertising printed over its artwork. The four diagrams instead use matching original scans from a [cleaner copy of the same book](https://hasanboy.uz/wp-content/uploads/2018/06/Cambridge-Practice-Tests-for-IELTS-12.pdf), with its URL and SHA-256 recorded in each visual's provenance. Redrawn third-party charts were rejected.

Headers, page numbers, instruction text, scan borders and footer advertising are cropped away. Cambridge 19's separate PDF `Artifact / Watermark` layer is removed before rendering. The user subsequently requested conservative restoration of the remaining three scans while preserving their original appearance.

`WritingTaskImage` now applies an sRGB channel correction only to the three immutable Cambridge 19 Test 2, 3 and 4 source filenames. Each displayed channel is `clamp((16B - 7G) / 9)`: neutral greys are unchanged, while the pale blue cast is reduced. This is a per-pixel display filter, without spatial sampling, blurring, inpainting, reconstructed text or replacement artwork. Image files, source hashes, dimensions, chart geometry and labels stay intact. The same renderer covers active tests, resumed drafts and saved Analyze/review snapshots.

**Grey portions of the logo embedded in chart shading remain visible.** They cannot be distinguished from original grey artwork by a channel correction. A clean scan is still required for completely unmarked artwork; these variants must not be described as fully watermark-free.

### Restoration attempt and rejected variants

Built-in `image_gen` editing was tried with the original three scans. The returned images were rejected because they reconstructed details and omitted some faint guide lines. None of those outputs replaces a source asset. The accepted implementation is the deterministic display correction above.

Prompt set used for the rejected built-in edits:

> Use case: precise-object-edit. Edit target: the attached ORIGINAL Cambridge IELTS scanned test diagram. Primary request: perform conservative scan restoration ONLY: remove the very pale blue/purple diagonal M-shaped advertising watermark embedded across the scan and gently improve legibility.

The per-image preservation requirements were:

- Test 2: Two black and white Porth Harbour maps, one in 2000 and one today. Preserve every single shoreline, wave, arrow, boat, building, car park, road, beach, compass, label and title at its EXACT original position and size.
- Test 3: The black and white ethanol biofuel production diagram. Preserve every arrow, tree, crop, tractor, processing vessel, cellulose piece, molecule, microbe, vehicle and label EXACTLY. Preserve the wide grey circular arrows and their exact shapes and shading.
- Test 4: A pie chart above a horizontal bar chart for dance classes. Preserve all original fonts and text, pie slice boundaries, fill shades, all six bar lengths, category labels and all numeric values EXACTLY.

Each prompt ended with:

> STRICT INVARIANTS: retain the exact original composition, aspect ratio, typography, geometry, stroke positions, data values and grayscale appearance. Do not redraw, recreate, redesign, stylize, crop, rearrange, add, remove or substitute any actual diagram element. Do not typeset new labels. Remove only the unrelated pale watermark and scan haze. Keep the original educational artwork visually identical. White background; no new text, no added watermark. Output one restored version of this same image.

## Integration and checks

- Writing uses the existing full 60-minute runner with original Task 1 + Task 2 pairings. Speaking seeds the existing examiner with all four Part 1 questions, the complete cue card, and all six Part 3 questions. It adds no invented follow-up or sample answer.
- Cambridge filtering and the eleven book cards use the same component as Reading/Listening. Display numbers use `(book - 11) * 4 + test`; legacy tests follow at 45 while retaining stored IDs and original full-mock positions.
- Full-paper duplicate checks cover the live Writing/Speaking catalogs. Shared individual tasks in older mixed practice papers do not create a second copy of a complete Cambridge paper.
- Existing curated vocabulary packs keep their source IDs. Cambridge productive papers have no curated vocabulary pack yet, matching the existing policy for Cambridge Reading; old packs are never assigned by display number.
- `node scripts/validate-cambridge-productive.mjs` verifies source records, image hashes, complete parts, stable legacy IDs and numbering.
- `node scripts/test-listening-parts-ui.mjs scripts/tests/cambridge-productive-ui.tsx` checks book filtering, the complete examiner question sequence, original images in resumed Writing tests and source images in saved Analyze/review for every imported book.
