# Reading content repairs — 5 December 2026

**Qisqa natija:** 35 testdagi 105 passage tekshirildi. 10-test yangi urinishlardan olib tashlandi; uning joyi Coming soon bo‘lib qoladi. 16-test tartibi va savol raqamlari tuzatildi. 1-test Q10 javobi — **soldiers**. Qisqartirilgan 13 matn manbadan to‘ldirildi; Mary Rose va dinozavrning original chizmalari tiklandi. Qo‘shimcha kalit va topshiriq xatolari ham tuzatildi. Quyida har bir o‘zgarishning manbasi va nashrlar orasidagi farqlar qayd etilgan.

Scope: all 35 numbered Reading catalog entries, 105 unique passages and 1,401 answer slots. Test 10 contained 41 slots and has been withdrawn from new attempts. The remaining 34 published papers each contain exactly 40 consecutive answer slots. Catalog numbering remains stable.

The reference inventory is [reading-content-sources.json](../scripts/fixtures/reading-content-sources.json). It records a reference for every passage and source/transcription SHA-256 checksums for the 13 restored passages. References are independently checked reproductions; they are not claimed to be publisher-certified originals. Original printed diagrams were obtained from the scans linked below.

## Requested changes

| Request | Result |
| --- | --- |
| Test 10 | Unavailable / Coming soon in the catalog; fresh direct launches are blocked. Its archived paper remains resolvable solely to avoid losing saved attempts. |
| Test 16 | William Gilbert → The dingo debate → Pacific navigation and voyaging. Questions, group ranges, passage references and rendered groups are renumbered 1–40. Stable answer IDs are retained. |
| Test 1 Q10 | `soldiers`, confirmed against the source question and answer key. `treatment` was incorrect. |
| Tests 1, 3 and 21 and the rest of the bank | All 105 passages compared with reference content. Thirteen contained missing prose, introductory material or glossary notes and were restored from the checked reference text. No new passage prose was composed. |
| Test 5 Mary Rose | Original two-stage illustration restored as inline SVG contours, with all five numbered callouts and working answer fields. |
| Additional errors | Verified key corrections, original museum question wording/type, flowcharts and timeline context restored; evidence quotations updated to remain verbatim after source restoration. |

Marie Curie Q10 references: [IELTS Mentor](https://www.ielts-mentor.com/academic-reading-samples/the-life-and-work-of-marie-curie), [source answer collection](https://www.scribd.com/document/1007925605/Curiosity-2-0). The correct spelling is **soldiers**.

## Complete passage restorations

| Passage | Previous → restored words | Reference |
| --- | --- | --- |
| Young children's sense of identity | 600 → 886 | [Mini IELTS](https://mini-ielts.com/296/reading/young-childrens-sense-of-identity) |
| Venus in Transit | 852 → 909 | [Mini IELTS](https://mini-ielts.com/282/reading/venus-in-transit) |
| Stadiums: past, present and future | 871 → 903 | [Engnovate](https://engnovate.com/ielts-reading-answers/stadiums-past-present-and-future/) |
| To Catch a King | 556 → 984 | [Engnovate](https://engnovate.com/ielts-reading-answers/to-catch-a-king/) |
| How the other half thinks | 718 → 744 | [Checked reference](https://engnovate.com/ielts-reading-answers/preface-to-how-the-other-half-thinks/) |
| How stress affects our judgement | 927 → 954 | [Engnovate](https://engnovate.com/ielts-reading-answers/how-stress-affects-our-judgement/) |
| Robot Umpires | 935 → 964 | [Engnovate](https://engnovate.com/ielts-reading-answers/robot-umpires/) |
| Robots and us | 934 → 976 | [Engnovate](https://engnovate.com/ielts-reading-answers/robots-and-us/) |
| Australian parrots and their adaptation to habitat change | 884 → 895 | [Checked reference](https://engnovate.com/ielts-reading-answers/australian-parrots-and-their-adaptation-to-the-habitat-change/) |
| A second attempt at domesticating the tomato | 699 → 828 | [Engnovate](https://engnovate.com/ielts-reading-answers/a-second-attempt-at-domesticating-the-tomato/) |
| The development of the silk industry | 886 → 931 | [Checked reference](https://engnovate.com/ielts-reading-answers/the-development-of-the-silk-industry/) |
| The Discovery of a Baby Mammoth | 909 → 920 | [Engnovate](https://engnovate.com/ielts-reading-answers/the-discovery-of-a-baby-mammoth/) |
| What makes a musical expert? | 898 → 947 | [Engnovate](https://engnovate.com/ielts-reading-answers/what-makes-a-musical-expert/) |

Word counts include source introductory/glossary material. Paragraph boundaries were grouped under the original section labels; source wording and source notes are retained.

## Answer and question repairs

| Question | Corrected behavior | Reference |
| --- | --- | --- |
| Test 1 Q10 | `soldiers` replaces `treatment` | Marie Curie references above |
| Museums Q34 | Restored original neutral question stem; the old wording disclosed the answer | [Cambridge passage reproduction](https://mini-ielts.com/297/reading/the-development-of-museums) |
| Museums Q37–40 | Original TRUE/FALSE/NOT GIVEN format: FALSE, NOT GIVEN, FALSE, TRUE | Same source; older NO/YES responses to Q39/Q40 retain earned marks |
| Mind Music Q20 | `entertained` fits the site's existing “brain is kept …” prompt and the passage | [Passage](https://mini-ielts.com/1519/reading/mind-music) — some external keys retain `unoccupied` for a different blank formulation; that mismatched key was not copied |
| Rubber Q2 | NOT GIVEN replaces TRUE | [Next Band](https://www.nextbandielts.com/ielts-reading-answers/rubber), [Engnovate](https://engnovate.com/ielts-reading-answers/rubber/) |
| Rubber Q5 | NOT GIVEN replaces FALSE | Same Rubber references; the text never specifies an accidental discovery |
| Rubber Q12 | Accept `pneumatic tyre`, `pneumatic tire` and their three-word `first` forms | Same source text and question word limit |
| Katherine Mansfield Q6 | TRUE replaces NOT GIVEN, matching the original question's published key | [Answer sheet reproduction](https://www.scribd.com/document/919787523/C19-Reading-Test-01), [Next Band](https://www.nextbandielts.com/ielts-reading-answers/katherine-mansfield) |
| We have Star performers! Q24 | `working environment` replaces company-name alternatives absent from the passage | [Mini IELTS solution](https://mini-ielts.com/1373/view-solution/reading/we-have-star-performers), [Engnovate](https://engnovate.com/ielts-reading-answers/we-have-star-performers/) |

## Diagrams and source layouts

- Mary Rose: Cambridge IELTS 11, Test 2, printed page 44, reproduced in [source scan](https://websitecmscdn.s3.ap-south-1.amazonaws.com/raising_the_mary_rose_reading_answers_e72ba564a9.pdf). Original ink boundaries were converted to inline SVG paths, preserving the panels, proportions, labels and numbered leaders. Display requires no external image request.
- Walking with Dinosaurs: IELTS Trainer, Test 1, diagram reproduced in [source scan](https://ieltsfever.org/wp-content/uploads/2021/07/Academic-IELTS-Reading-Test-143.pdf). Original dinosaur geometry and Q7–9 leaders are preserved as SVG paths.
- Test 25 Q8–13 flowchart: source contextual stages restored from [MK081](https://murodkamilov.uz/reading/practice81/).
- Test 26 Q10–13 flowchart: source contextual stages restored from [MK082](https://murodkamilov.uz/reading/practice82/).
- Test 30 Q1–13 timeline: original contextual notes and date groups restored from [MK086](https://murodkamilov.uz/reading/practice86/).

## Source differences resolved without damaging valid content

- Tests 8 and 9 are assembled mocks, already described as “Original passages combined.” A passage can occupy a different position in such a mock than in another published collection. Their passages were not replaced or duplicated merely to imitate a different collection. Test 16's explicitly requested source order was restored.
- Test 18's Parrots → Yawning → History order matches the user's supplied Word source. An unrelated edition places Parrots elsewhere; this does not override the supplied source.
- Musical expert Q27 remains **C**. The source answer collections agree on C; an earlier isolated B key was inconsistent. See [Next Band original collection](https://www.nextbandielts.com/ielts-reading-answers/real-exam-volume-1-test-1) and [Engnovate](https://engnovate.com/ielts-reading-answers/what-makes-a-musical-expert/).
- Test 28 retains the previously restored user-supplied text and seven verified corrections. The current MK084 page uses adapted supporting material and cannot override that exact supplied version. Its existing full-text checksum remains pinned by the evidence suite.
- Tests 31–35 have source passages and checked keys, but their sentence-level review highlights are not fully curated. When no precise reviewed quotation exists, the renderer deliberately shows no invented highlight. This is separate from passage completeness.

## Saved attempts and regression checks

Canonical source repairs refresh known Reading snapshots by stable section/question IDs. Existing submitted answers remain intact. Complete papers return in canonical order; partial reviews retain their selected sections. Known obsolete keys trigger regrading through the existing history/full-mock mechanisms.

Vocabulary excerpts for restored passages were also refreshed from the actual source sentences. Twenty-two terms inherited from adapted text/question summaries were replaced with existing reviewed lexicon terms present in the passage; Test 16's vocabulary parts follow the repaired order. Original imported answer fixtures retain their historical keys with separately documented, sourced accepted corrections.

`node scripts/validate-reading-bank.mjs` now also runs the content-integrity guard. It verifies all catalog references, all active papers' 40 slots, the 13 transcription checksums, restored order, retired Test 10, diagrams, corrected keys and saved-paper restoration. UI and browser validation results are recorded with the release handoff.

Release checks passed: TypeScript, Vite production build, Reading bank/content guard, paired Reading/Listening 23–30 source-key/audio integrity checks, 147 rendered passage layouts with 1,882 saved question cards, practice/simulation persistence, saved-review/history/full-mock regrading, and interface translations. Edge browser checks at 1366px and 390px verified both source diagrams, flowchart/timeline controls, answer persistence after reload, read-only review and Test 16's visible question cards. Diagram screenshots were also visually compared with the scans.

No claim is made that third-party reproductions are official Cambridge certification or that differing editions have one universal passage number. The changes above follow the specified source edition and preserve the user's supplied materials where available.
