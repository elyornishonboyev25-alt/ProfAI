# IvyGoo podcast selection, 31 December 2026

The first 300 podcast records and 40 shadowing clips retain their original IDs and order. The next 600 podcast records contain 300 Listening and 300 Speaking episodes. The full catalog has 549 Listening and 351 Speaking items. Each source URL and channel is stored in `backend/src/data/educationalMedia.json`.

## Listening

The additional English-language explanations, travel stories, interviews and talks range from 15:00 to 39:44. The 16 channels include TED, Veritasium, The B1M, Wendover Productions and Not Just Bikes. Selection favours intelligible explanations, narrative structure, and opportunities to practise listening for evidence, cause and effect, numbers and place names. The 15–40 minute filter includes 88 existing episodes as well.

## Speaking

The additional BBC Learning English selections include 290 episodes of 6 Minute English and 10 of Real Easy English. Both use a presenter exchange with questions and vocabulary discussion. Some episodes include recorded guest excerpts. These are conversation practice, not official IELTS interviews. Each has an original practice question and suggested expression in `conversationPrompts.json`. The expression is a suggestion for the learner's response, not a quotation or a claim that it occurs in the recording.

## Checks and limits

The verification date for these additions records the YouTube metadata check through vidIQ. Selection used channel identity, format, titles, duration, and available descriptions. Two series transcripts were sampled across the candidate pool. Individual playback, region restrictions and every speaker turn have not been independently verified. No video, audio or caption files are redistributed. CEFR levels are editorial estimates.

Run `npm run test:educational-media` for ID, normalized title, prompt, duration, API and interface checks. After a backend build, `node --test backend/scripts/study-plan.test.mjs` checks the 300-day IELTS rotation. In a dual course, the remaining study time affects the Listening choice.
