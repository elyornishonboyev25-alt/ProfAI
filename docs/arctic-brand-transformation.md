# ivyGoo Arctic Liquid Glass and brand identity

The existing application now inherits one navy and silver-blue material system with the Arctic penguin identity, real loading states, production application icons and an updated PWA manifest. Shared theme changes apply across the existing routes. Page content, APIs, authentication, payments, permissions, exam timing, scoring and saved attempts are unchanged.

## Reference and visual scope

The supplied glossy icon and wordmark establish the brand direction. The later Dashboard reference establishes its desktop composition and density. The Dashboard retains the target / study / insights columns and Continue Learning section. Its extra desktop top spacing, target-panel material, white score ring, chart colors, card density, progress badges and white preparation button now follow that reference. Desktop Dashboard now shows only its existing notification and settings controls, as in the supplied reference; language and support remain in the sidebar. The shared expanded desktop sidebar is 288px, while collapsed and compact navigation retain their existing behavior.

The existing navy migration already covers feature CSS, opacity-aware Tailwind accents, charts, form focus, navigation, floating surfaces and error/answer exceptions. This change refines that shared foundation and replaces the brand throughout its existing consumers: sidebar, mobile header, authentication, landing/footer areas, launch boundaries, diagnostic/error screens, install prompts, social artwork and SAT report artwork. No new product sections or navigation destinations were added.

Source inventory: 798 CSS/TS/TSX and configuration files were snapshotted before this task. Existing routes and nested feature styling were reviewed through the source inventory and previous global audit. Browser scope is listed separately below; source coverage is not a claim that every authenticated state was opened.

## Tokens and glass materials

| Group | Values / behavior |
| --- | --- |
| Navy | 950 #0B1424, 900 #101A2B, 850 #152236, 800 #1B2B43, 700 #263B53, 600 #354E6B, 500 #425B76 |
| Arctic | 700 #254C80, 600 #37659C, 500 #527EB5, 400 #7EA4D4, 300 #A9C3E5, 200 #CEDDF1, 100 #E4EBF8, 50 #F1F5FC |
| Compatibility | `--ivy-blue-*` aliases the Arctic palette; existing app, silver, liquid and workspace token APIs remain supported |
| Surfaces | frosted cards, elevated floating glass, navy primary controls, large navy panels |
| Detail | white optical borders, restrained internal reflections, navy environmental shadows, opacity-aware primary/ivy utility palettes |
| Accessibility | visible focus, existing dark preference, reduced motion/transparency/effects, forced colors and backdrop-filter fallback |

Color migration follows the existing shade and opacity hierarchy. Pale accents remain pale; deep actions use multiple navy gradient stops. Incorrect answers, errors, destructive actions, urgent/recording states, grammar marks, successful outcomes, warnings, medals, premium gold and meaningful source illustrations retain their semantic colors. Legacy variable names containing `red` remain compatibility names for navy values. User-owned uncommitted legacy theme files are preserved; the active shared foundation overrides their decorative values.

## Production brand assets

Everyday logos use transparent, path-based SVGs at the existing 844:310 ratio. The wordmark now uses Segoe UI Bold Italic outlines at their natural proportions instead of hand-drawn geometric letters. Light/dark variants and existing brand containers remain supported. Building these assets uses the isolated Python toolchain with FontTools and the installed Segoe UI Bold Italic font; the frontend fetches no additional font.

The user's latest 1254px icon attachment matches `ivygoo-app-icon-master.png`. The browser favicon is now `public/favicon.png`, an exact byte copy of that supplied artwork, with SHA-256 `0dac17527b26b3810142e43fe581786dfcf4677a859d9abb70fd59aabb086b6e`. HTML points directly to that PNG with a fresh version. The old simplified SVG favicon has been removed; ICO and small PNG fallback sizes derive from the same artwork. The original generated master is not repainted, cropped or recolored. Its historical creation prompt remains in `docs/arctic-brand-image-prompt.txt`.

| Use | Location |
| --- | --- |
| Main vector logo | `public/brand/ivygoo-logo.svg` |
| Light/dark variants | `public/brand/ivygoo-logo-light.svg`, `public/brand/ivygoo-logo-dark.svg` |
| Symbol / monochrome | `public/brand/ivygoo-symbol.svg`, `public/brand/ivygoo-symbol-monochrome.svg` |
| PNG and legacy logo alias | `public/brand/ivygoo-logo.png`, `public/brand/ivygoo-horizontal.svg`, `public/brand/ivygoo-horizontal.png` |
| 3D master | `public/brand/ivygoo-app-icon-master.png` |
| Browser icon | `public/favicon.png`, `public/favicon.ico`, `public/favicon-16x16.png`, `public/favicon-32x32.png`, `public/favicon-48x48.png` |
| Apple / PWA | `public/apple-touch-icon.png`, `public/icon-192x192.png`, `public/icon-512x512.png`, `public/icon-maskable-512x512.png` |
| Existing icon aliases | `public/ivygoo-icon-192.png`, `public/ivygoo-icon-512.png`, `public/logo.svg` |
| Sharing | `public/og-image-source.svg`, `public/og-image.png` |

HTML metadata uses cache-versioned SVG/ICO declarations and an Apple icon. The manifest separates ordinary and maskable icons. Legacy install/share consumers have updated cache versions. The generator rebuilds deterministic SVG/PNG/ICO exports from the committed vector paths and 3D master without adding application dependencies.

## Genuine loading architecture

`src/components/brand/BrandLoader.tsx` provides `PenguinMotion` and `InlineLoader`. The 1.6-second gait uses transform/opacity only. Reduced motion keeps a static penguin and indicator. Existing localized labels and accessible status boundaries are retained without duplicate visible announcements.

`BrandPageLoader` now uses the penguin for the existing hydration, protected access, lazy-route, test-preparation and class-loading boundaries. `LoadingSpinner` and the existing shared Button pending state use the compact indicator. The Button retains its disabled behavior and exposes `aria-busy`. Static startup HTML uses the matching `public/brand/ivygoo-loader.svg` while the real application module loads. Existing startup recovery/retry logic is preserved. There are no new loading timers, invented percentages or delays after readiness.

## Verification

| Check | Result |
| --- | --- |
| Production build | Passed: 3,811 modules; PWA generated successfully |
| TypeScript | `tsc --noEmit` passed |
| Changed source lint | Passed with zero warnings/errors |
| Complete repository lint | 535 errors remain in unrelated existing backend/scripts/bundled sources; no repository-wide lint-clean claim |
| Branding | Passed across 1,168 source/public files |
| Localization | Passed: 2,815 English source strings and 2,558 reviewed interpolation entries; missing Passage/Untimed Uzbek/Russian entries completed |
| Asset validation | PNG dimensions, 16/32/48 ICO images, transparent logo/master, genuine SVG paths, metadata and built manifest paths passed |
| Loader browser behavior | Genuine blocked module/route requests show loaders; release removes them; one visible status; reduced motion and 1.6s gait; dark logo; data failure and retry passed |
| Filled Dashboard | Synthetic non-reference values produce a calculated 88% score ring; source score/target fields, weekly activity, leaderboard and preparation navigation passed |
| Production route matrix | 111 completed-content route/viewport states passed without document overflow or uncaught page errors; catalogs are explicitly awaited |
| Responsive Dashboard | Production build captured at six requested sizes plus the 1632x964 supplied-reference size; no overflow |
| Stable geometry | Completed IELTS/SAT card grids compared across the old/new shared sidebar widths: no grid movement; logo container remains 44px at its original ratio |

Local screenshots and JSON evidence are under `tmp/arctic-brand/`. `before/` contains 24 early baseline states. Some initial catalog captures were still loading and their document heights are excluded from geometric conclusions. `production-all/` contains the final completed-content route matrix; the capture script waits for real lazy catalogs before accepting those pages. `filled/` contains the representative production Dashboard, and `loading/` includes startup, reduced-motion route loading, dark mode and retry/error evidence.

The final Dashboard reference capture is `tmp/arctic-brand/filled/dashboard-1632-ring-checked.png`. Its SVG progress attributes and white stroke were verified after two browser paint frames; this wait exists only in visual QA and adds no application loading delay.

The requested sizes are 1920x1080, 1600x945, 1440x900, 1280x800, 768x1024 and 390x844. Major areas include Dashboard, IELTS, SAT, account, profile, premium, classes, admissions, vocabulary, community and AI Tutor; additional existing routes and public authentication screens are sampled. The reusable browser scripts and JSON logs record the exact tested routes.

## Performance and limits

The browser favicon deliberately retains the supplied 1,589,905-byte PNG because exact artwork was requested. It is included in the PWA cache. Production logo PNGs remain legacy exports; normal navigation uses vector paths. There are no new frontend dependencies. Existing nested/catalog blur reductions are retained. No device-wide benchmark or full assistive-technology certification was performed.

Browser tests use synthetic accounts and intercepted API responses in disposable contexts. No live user information was replaced with reference-image data. Owner-only content, every possible result/detail state, real payments, live OAuth and paid voice services were not exercised. Existing bundle-size and static/dynamic import warnings remain. Original exam source content and inline diagrams are preserved.

Publication integration: the two design commits were replayed onto the current remote main (`fcef9c7f2`) in an isolated checkout. Conflicts retain the remote functionality and apply presentation changes only. No unrelated local history, force push or branch reset is used. The integrated source passes TypeScript, production build, translations, conflict-file lint and production browser smoke checks. The original working directory and its pending changes are preserved.

## Files created or modified

- `docs/arctic-brand-image-prompt.txt`
- `docs/arctic-brand-transformation.md`
- `index.html`
- `public/apple-touch-icon.png`
- `public/brand/ivygoo-app-icon-master.png`
- `public/brand/ivygoo-horizontal.png`
- `public/brand/ivygoo-horizontal.svg`
- `public/brand/ivygoo-loader.svg`
- `public/brand/ivygoo-logo-dark.svg`
- `public/brand/ivygoo-logo-light.svg`
- `public/brand/ivygoo-logo.png`
- `public/brand/ivygoo-logo.svg`
- `public/brand/ivygoo-symbol-monochrome.svg`
- `public/brand/ivygoo-symbol.svg`
- `public/favicon-16x16.png`
- `public/favicon-32x32.png`
- `public/favicon-48x48.png`
- `public/favicon.ico`
- `public/favicon.png`
- `public/icon-192x192.png`
- `public/icon-512x512.png`
- `public/icon-maskable-512x512.png`
- `public/ivygoo-icon-192.png`
- `public/ivygoo-icon-512.png`
- `public/logo.svg`
- `public/og-image-source.svg`
- `public/og-image.png`
- `scripts/generate-arctic-brand.py`
- `scripts/test-arctic-loading-browser.py`
- `scripts/test-arctic-pages-browser.py`
- `scripts/validate-arctic-brand.py`
- `src/components/Button.tsx`
- `src/components/LoadingSpinner.tsx`
- `src/components/brand/BrandLoader.tsx`
- `src/components/brand/BrandLogo.tsx`
- `src/components/brand/brand-loader.css`
- `src/components/brand/brand.css`
- `src/components/brand/penguin-paths.json`
- `src/components/common/BrandPageLoader.tsx`
- `src/features/companion/CompanionPrompts.tsx`
- `src/features/sat/resultReport.ts`
- `src/i18n/ru-additions.ts`
- `src/i18n/uz-completion.ts`
- `src/pages/SpinWheel.tsx`
- `src/styles/dashboard-learning.css`
- `src/styles/midnight-navy.css`
- `vite.config.ts`


## November 29 presentation corrections

- Removed the redundant leaderboard eligibility notice from manual submission and saved-result display. Short attempts still retain `leaderboardEligible: false`; scoring, saved answers and duration stay intact. The normal submission confirmation remains.
- Corrected unmarked percentage alpha values in exam workspace, focused input and vocabulary CSS. Values such as `/ 7` had clamped to opaque black; they now use `/ 7%`. Result-header styling targets the top bar rather than every nested header. Portal primary buttons receive the navy material directly.
- Desktop Dashboard retains its three columns, real metrics and existing navigation. At 1632×964: target x356/y115/w292.8/h564; study x664.8/w613.5; insights x1294.2/w303.8; Continue Learning x356/y695/w1242/h245. These bounds follow the supplied reference. Mobile breakpoints remain responsive.
- Validation: TypeScript and production build pass. Browser checks cover 28 desktop/mobile route states, six result widths (2253 down to 320px), saved short-attempt reload, answer filters, correct-answer visibility, original favicon bytes, loading/error/retry and dark wordmark behavior. UI suites cover 35 Listening papers, direct submission eligibility, final-audio-only 120-second review, playlist/error/reload behavior and the unchanged Reading timer. Fixtures use disposable synthetic accounts.
