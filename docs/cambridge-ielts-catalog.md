# Cambridge IELTS 11–21

The 11 user-supplied Academic PDFs provide **44 Reading papers and 44 Listening question papers**, with four tests per book. **All 44 Reading papers and all 44 Listening papers are available with matching content and recordings.** Writing, Speaking, answer-key pages and advertisements are excluded from the displayed questions.

The book's ordinal test number determines both skills' catalogue position:

| Book / test | Reading and Listening number |
| --- | --- |
| Cambridge 11 / 1 | 1 |
| Cambridge 12 / 2 | 6 |
| Cambridge 13 / 1–4 | 9–12 |
| Cambridge 14 / 1–4 | 13–16 |
| Cambridge 15 / 1–4 | 17–20 |
| Cambridge 16 / 1–4 | 21–24 |
| Cambridge 17 / 1–4 | 25–28 |
| Cambridge 18 / 1–4 | 29–32 |
| Cambridge 19 / 1–4 | 33–36 |
| Cambridge 20 / 1–4 | 37–40 |
| Cambridge 21 / 1–4 | 41–44 |
| Cambridge 21 / 4 | 44 |

Cambridge 12 prints its four tests as 5–8. These are represented as ordinal tests 1–4, preserving the Reading/Listening pairing. Books 1–10 are excluded from this collection. Existing Cambridge 1 papers remain in the legacy tail; excluding old books from the new collection does not authorize deleting unrelated existing tests.

## Source records

- `src/data/cambridgeIeltsPapers.json`: complete papers, unique question IDs and explicit `needs-audio` states.
- `src/data/cambridgeIeltsSources.json`: supplied filenames, PDF SHA-256 values, source/media records and verified replacements.
- `src/data/cambridgeIeltsAnswerKeys.json`: independently transcribed printed keys, unordered answer ranges and original option lists where existing widgets use words instead of source letters.
- `src/data/cambridgeReadingPresentation.json`: native question text and controls for all 132 Reading passages, keyed by stable section/question IDs.
- `src/data/cambridgeListeningPresentation.json`: native question groups, controls and inline map geometry keyed by Listening section and question IDs.
- `public/assets/cambridge-ielts/panels`: 455 immutable panels retained for archived source markup and older app builds.

All 44 Reading papers use the shared exam typography and question cards: selectable question text, radio choices, matching menus, inline completion fields, semantic tables and option banks. Full question-page drawings and detached answer grids are replaced by native HTML. Passage titles appear in the passage heading. The Falkirk Wheel, Mary Rose and Roman qanat figures remain inline SVG; the biogas flowchart uses native boxes and SVG arrows. No displayed drawing depends on a raster image or external image decoder.

`presentCambridgeReadingSection` applies the same presentation to saved snapshots through their stable IDs. Canonical placeholder questions were replaced with the source wording, while verified whole-paper replacement identities stay intact. Cambridge 11 Test 1 Reading question 28 uses the printed answer **B**, correcting an OCR misread of **8**. Cambridge 15 Test 4 question 7 has two visible fields, joined for grading as **one** numbered answer; both orders of leaves/bark are accepted and older single-field answers still work.

Passage text was checked for OCR artifacts and broken paragraph joins. Corrections include the two-column Cork passage, the opening sentence on Cambridge 13's Artificial Artists continuation, and the Saving the Soil and Book Review continuations in Cambridge 13 Test 4. Their original words and paragraph boundaries were restored from the supplied pages. Blank space below question drawings is trimmed without changing their geometry.

Parenthesized answer alternatives preserve their surrounding words: `(its/huarango/the) branches` accepts `branches`, `its branches`, `huarango branches` and `the branches`, never bare `its`. Accepted Reading variants respect the printed word limit. Numbered answers accepted in either order earn one mark per distinct match, including partial credit.

## Listening presentation and audio

All 44 Cambridge Listening papers use the shared IvyGoo Listening workspace, including resumed drafts, Full Mocks and direct review links. Notes, forms, tables and flow charts have numbered fields in the question content. Choice and matching questions use the shared Listening controls. Maps and plans render as inline SVG. Resuming a draft or opening a saved review applies the current presentation through the original section and answer IDs, preserving the learner's responses.

Map labels and answer controls share the same workspace, with a sticky map preview for narrow screens. Analyze loads the recording for the displayed part and offers timestamp buttons alongside its transcript. Timed transcripts come from the exact recordings served by IvyGoo. Audio-derived passages are labeled as such. The Cambridge 11 Test 1 Part 1 audioscript uses the checked speaker turns and answer evidence, aligned to the Cambridge recording. `node scripts/validate-listening-transcripts.mjs --require-all` checks coverage, media hashes, timings and answer quote offsets.

Cambridge 12 ordinal Test 2 (printed Test 6, catalogue Test 6) reuses the existing `ielts-listening-33` recording. Its local copy is `/audio/cambridge-ielts/12-test-2.mp3`, lasts 2028.054 seconds and matches the existing verified transcript's SHA-256:

`a7ffb25f004ebcd0d8f2d72d4ec79773a98cc0c78e15bd8556ba2c7e380a2ef6`

The supplied Cambridge 12 `Test 5 Section 1–4`, `Test 7 Section 2–4`, `12test7s1.mp3` and `Test 8 Section 1–4` recordings complete printed Tests 5, 7 and 8 (ordinal Tests 1, 3 and 4). All 12 MP3s retain their original bytes. Full recordings are compared with all 120 numbered questions, including the Sheepmarket map, choices and printed answer keys; per-question evidence is recorded in the media manifest. The four supplied Test 6 parts also match the already available paper, so the original verified continuous recording and its archived replacement identity are retained without adding duplicate files or another test.

The user-supplied `Cambridge 19 Audio CD.rar` and `IELTS 21 AUDIO.zip` add all eight papers from those books. The archives contain 16 and 25 MP3 files respectively. Cambridge 21's split parts are joined in numeric segment order without re-encoding; single-file parts retain their original bytes. All eight tests expose four complete part recordings so practice can play an individual part and simulation advances through all four.

`@ieltsbank Audio CD Cam 16.rar`, `@ieltsbank Cambridge 17 Audio.rar` and `剑18 test 1-4.zip` add all 12 papers from Cambridge 16–18. Each archive contains 16 complete part recordings. All 48 MP3s retain their original bytes and encoding. Opening and closing audio samples are compared with each source question paper; all files are decoded from beginning to end and checked in the browser.

The 64 individually supplied Cambridge 11, 13, 14 and 15 recordings add their 16 papers. Cambridge 14's files have `.mp3` names but contain AAC in M4A containers; hosted files use the correct `.m4a` extension. The supplied `C14T2S4.mp3` also appends the next test after the complete weather-forecasting lecture. Its hosted copy retains the first 515 seconds, cut in silence after the closing announcement and before Test 3 begins, without re-encoding the AAC frames. Every other single-file part retains its original bytes.

`CAMBRIDGE IELTS 20 AUDIOS (@REALEXAMIELTS).zip` adds all four Cambridge 20 papers. Its 16 real M4A files are distinct from the AppleDouble `._` metadata entries, which are excluded. Each complete recording is compared with all ten numbered questions in its part, including choices, answer order and map positions: **160/160 questions match the site's supplied Cambridge 20 Academic paper**. Per-question spoken-content evidence and the exact printed answers are recorded in the media manifest. This verifies this particular supplied set; it does not assume that similarly named Internet uploads are interchangeable. In particular, Test 3 Part 4 matches the canonical printed questions 38–40, rather than the adapted legacy paper mentioned below.

`cambridgeIeltsSources.json` records each supplied archive's SHA-256 and every original track's name, SHA-256 and duration. Loose recordings retain individual-file provenance. Each of the 172 hosted parts has its own hash and duration; joined durations match their source segments, and the one reviewed trim records its original duration and retained range. The continuous Cambridge 12 Test 6 recording brings the total to 173 hosted recordings. Playback URLs for supplied parts include the recording's hash as a version query so an earlier CDN response cannot hide newly published audio. File decoding and spoken content are checked against the supplied question papers before release. Test/question IDs, Reading pairings and catalogue positions remain the same.

No paper in the current Cambridge 11–21 collection is awaiting audio. The pending-audio guard remains available for future incomplete imports; it prevents launches through catalogue cards, direct routes, source-test route state and saved active sessions. A pending replacement never removes an available old recording.

[Cambridge's resource instructions](https://cambridgeonehelp.cambridge.org/hc/en-gb/articles/31224501171986-Where-do-I-find-my-student-resources) describe accessing downloads through the book's resources or an activated Cambridge One code. [Cambridge's retired-course guidance](https://www.cambridge.org/az/cambridgelms/student-parent) explains the resources for IELTS 10–15. No missing recording is represented by a fabricated URL, unrelated track or synthetic narration.

The existing Listening runner handles the verified recording. Its two-minute review period starts only when the final recording ends; its saved deadline, automatic submission and review-playback safeguards remain in force. Reading timing is unchanged.

## Catalogue and duplicate handling

Both skills reserve positions 1–44 for Cambridge. Remaining old papers follow from 45 in their previous relative order. Stable old paper/question IDs, result records, source objects and archived review routes remain intact. Renumbering does not change existing full-mock source IDs. Existing cover assets are retained.

The Cambridge IELTS 1 Reading papers are retired from new attempts. Reading
Full Test 45 is the existing Cambridge IELTS 9 Academic Test 4
(`reading-roadmap-full-1`). The Cambridge 1 source papers remain available
through review of submitted results.

Seven old Reading entries and one Listening entry are removed from discovery after complete-paper comparison:

| Existing paper ID | Cambridge source |
| --- | --- |
| `reading-roadmap-full-5` | 11 / 2 Reading |
| `reading-roadmap-full-7` | 11 / 3 Reading |
| `ielts-reading-full-vol7` | 13 / 3 Reading |
| `ielts-reading-full-vol10` | 16 / 1 Reading |
| `reading-roadmap-full-3` | 17 / 1 Reading |
| `ielts-reading-full-vol2` | 20 / 1 Reading |
| `ielts-reading-full-vol3` | 20 / 2 Reading |
| `ielts-listening-33` | 12 / 2 Listening |

Comparison checks every part's prose, prompts, choices, keys and source layout. Database IDs, radio-group names and explanatory review notes do not establish source identity. A shared passage or audio part never removes a whole old test.

Adapted papers stay: the previous Cambridge 15/Test 1 version changes question 31's options; the previous Cambridge 20/Test 3 version changes questions 38–40; the previous Cambridge 17/Test 2 version has a conflicting summary key. The new Cambridge 17/Test 2 key uses the printed answer **mistakes** for question 38. Mixed papers, including old Listening 24, remain.

## Verification

`npm run validate:cambridge` checks all 88 papers against the printed keys, including original Roman/letter-to-word widget mappings: **40/40 for every paper**. It also checks pairing, all 40 numbered slots, IDs, readiness, local audio, native SVG geometry/content hashes, absence of unrelated modules, original paragraph labels, cover assets, replacement identities and archived resolvability.

`npm run test:cambridge` adds catalogue, book-filter, archived source-panel, all 132 native Reading layouts, selectable correct choices, multi-slot input, unordered partial-credit, one-mark multipart answers and saved-review checks. It also launches all 44 Cambridge 11–21 Listening papers: 43 four-part playlists and the retained continuous Cambridge 12 Test 6 recording. It checks availability, MP3/M4A URLs, progression, the corrected weather-lecture boundary and final-track-only answer review. The standard Reading/Listening bank validators and Listening completion regression suite cover the existing exam system.
