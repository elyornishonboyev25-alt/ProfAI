## User account preference

- The user's personal ProfAI account is `elyornishonboyev000` (`elyornishonboyev000@gmail.com`). Use this account when the user asks to open their own account.

## Design preference

- Build new features and redesigns to the same professional visual standard as the site's IELTS and SAT catalogs. Match the surrounding site rather than introducing a plain, disconnected interface.
- Follow the current live palette and shared theme tokens: midnight navy actions, arctic/icy blue and silver glass surfaces, translucent cards, and subtle white highlights. Verify the live site and the final theme overrides before choosing colors; legacy variable names containing `red` or `crimson` can resolve to navy. Carry the treatment through headings, cards, navigation, filters, buttons, loading and empty states, and mobile layouts.
- Inspect the existing IELTS/SAT styles before making design decisions, and visually verify desktop and mobile layouts before delivery. Preserve readability, keyboard focus, and reduced-motion support.

# Repository workflow

- After completing a user-requested code change, commit only the files changed for that task and push the current branch to its configured upstream.
- Never include unrelated pre-existing changes, local secrets, environment files, local settings, or generated artifacts in the commit.
- If a push is blocked by authentication, network access, or a remote conflict, report the blocker clearly instead of force-pushing or broadening the commit scope.

## IELTS content integrity

- Before adding a Listening, Reading, Writing, or Speaking test, check the live repository catalog and source content for duplicates. Add it only when it is not already present; otherwise, tell the user that it already exists and request a different test.

## IELTS diagrams and Listening completion

- When the user supplies a map or small diagram, reproduce its original geometry, labels and details as an inline SVG/code drawing. Do not rely on a raster image, external image request, or image decoder for the displayed drawing. Keep it working in the test and Analyze/review, including saved attempts.
- Listening tests, including full mocks and practice, show a 2-minute answer-review countdown only after the final audio track ends and automatically submit when it expires. Keep the countdown visible inside the test and preserve its original deadline on reload. Earlier playlist tracks, loading failures and review playback must not start the countdown or submit the test. Reading, Writing and Speaking timing remains unchanged.
