# Listening 10 audio order correction

The existing assembled MP3 played the four question sections in reverse order:
After Action Review, Organising a Debate, Iron Age Village, then Poppy Reserve.
Between the debate and Iron Age sections it also contained an introduction to
a different Part 4 about purple dyes. Those instructions have no matching
questions in this test.

The original recording was transcribed through Ryusei's audio-upload website.
Its opening explicitly announces Part 4 and questions 31–40. The original
speech was compared with the matching audioscripts for every part, including
all forty answers. A separate WebUtility transcription of the public debate
recording independently confirmed the opening of the same discussion.

Original SHA-256:
`8b0a971a59282b2cfce79be3dc1365fc3807d744f140a8047bc207a28b1ea5d3`.

The corrected file retains these original time ranges, in question order:

| Part | Original range, seconds | Retained MP3 frames | Corrected duration |
| --- | --- | --- | --- |
| 1: Poppy Reserve | 1317.0–end | 16,657 | 435.121633 s |
| 2: Iron Age Village | 813.5–1316.9 | 19,272 | 503.431837 s |
| 3: Organising a Debate | 381.0–752.5 | 14,222 | 371.513469 s |
| 4: After Action Review | 0.0–379.0 | 14,510 | 379.023673 s |

The cuts fall in silence, outside all main speech and answer evidence. The
unrelated purple-dye introduction and a trailing partial end-of-test announcement
are excluded. Part 3 retains the source's short silent preparation interval and
“Now listen carefully” opening; a new spoken introduction was not synthesized.

Each retained section's encoded MP3 packet hashes were checked against a
contiguous subsequence of the original recording. The concatenated output's
packet hashes exactly equal the four retained packet lists in order. No speech
was re-encoded, synthesized or accelerated. A complete FFmpeg decode passed.

Corrected asset: `/audio/ielts-listening/listening-full-test-10-ordered.mp3`.

Corrected SHA-256:
`99847468fb11993e8bf68d7895a570c97a10ee3dd56877eb26138238dd60eada`.

The catalog and saved-review resolver select the corrected asset. All question
identities and the four sets of correct answers are retained. The Listening
review countdown still starts only after the final audio ends.

Matching sources:

- [Poppy Reserve and Iron Age Village](https://engnovate.com/ielts-listening-tests/ielts-vol-9-academic-listening-test-2/).
- [Organising a Debate, speaker-labelled transcript](https://tuhoc.dolenglish.vn/luyen-thi-ielts/rt-ielts-2026-q1-test-2-listening).
- [After Action Review Process, Part 4 only](https://mockonline.uz/listening/c929bb82-19b4-452e-b527-3f60b4320fd1).
