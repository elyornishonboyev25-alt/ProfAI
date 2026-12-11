# Approved ivyGoo brand refresh — 29 November 2026

The supplied horizontal logo and penguin icon replace the earlier redraws. Existing page, header, sidebar and logo layout boxes are retained. Authentication, payments, data, exam timing, scoring and saved attempts have no changes in this task.

## Source preservation and production assets

The approved source files were found in `D:/Downloads`. Their committed master copies are byte-identical to the originals:

| Supplied file | Committed original | SHA-256 |
| --- | --- | --- |
| `512da615-0fd3-4ff2-9186-cf61451fb970.png` | `public/brand/ivygoo-app-icon-master.png` | `d7d5de95129fbc025ec8bc57a87427dc50d27dd1900d30fbb3f2cc32d2e9186f` |
| `cbdf35d2-0f68-400f-9784-012216cc9bef.png` | `public/brand/ivygoo-logo-master.png` | `25ce173a7102cbd8d414b81911f619bc14cab2a064f9546ce2fb4b5fc2b2b089` |

`1937aee0-0367-417a-9bd2-e762561e151d.png` supplies the loading composition reference. The screenshot itself is not used as a background. Production crops remove exterior padding; the icon export clips only exterior glow at the rounded corners. Penguin geometry, lettering, internal reflections and RGB colors are not redrawn or recolored. These are transparent raster assets, with no claim of vector conversion.

| Purpose | Location |
| --- | --- |
| UI horizontal logo | `public/brand/ivygoo-logo.png` |
| Larger report/share logo | `public/brand/ivygoo-horizontal.png` |
| Compact symbol | `public/brand/ivygoo-symbol.png` |
| Original wordmark crop | `public/brand/ivygoo-wordmark.png` |
| Browser favicon | `public/favicon.ico`, `public/favicon-{16,32,48}x{16,32,48}.png`, `public/favicon.png` |
| Apple icon | `public/apple-touch-icon.png` |
| PWA icons | `public/icon-192x192.png`, `public/icon-512x512.png`, `public/icon-maskable-512x512.png` |
| Existing application aliases | `public/ivygoo-icon-192.png`, `public/ivygoo-icon-512.png` |
| Social card | `public/og-image-source.svg`, `public/og-image.png` |
| Reproducible exporter | `scripts/generate-arctic-brand.py` |

UI logo, loader icon and wordmark are approximately 96 KB, 55 KB and 48 KB. Full-resolution masters are not fetched by normal logo/loading components or precached. HTML, manifest, install prompts and SAT report URLs use `20261129-approved` cache versions. Superseded vector redraws and walking-penguin assets have been removed after checking runtime references.

## Reusable components and integration

`src/components/brand/BrandLogo.tsx` remains the central API for `BrandLogo`, `BrandMark` and `BrandLockup`. Its existing outer dimensions and accessible name are preserved; `object-fit: contain` preserves the approved image proportions. Consumers inherit the new artwork: expanded sidebar, mobile toolbar, top navigation, Navbar, landing/footer, authentication/showcase/device access, onboarding, admissions, Classes, article reader, SAT practice/review, results, shared shadowing, diagnostic and error pages. The wheel header now also uses `BrandLogo`; install previews and SAT printable reports use refreshed raster exports.

In the collapsed sidebar the existing 44px expansion button shows the approved 32px symbol. Its keyboard operation, accessible label, dimensions and expansion behavior remain. The original expanded home link stays in place. This avoids adding a row or overlapping navigation at shorter viewport heights.

`src/components/brand/BrandLoader.tsx` provides the stable icon/wordmark/progress composition and the existing compact `InlineLoader` API. `src/components/common/BrandPageLoader.tsx` connects it to the existing session, access, route, class and exam preparation boundaries. `src/App.tsx` changes only the initialization call to request the fullscreen variant. Existing feature spinners and skeleton layouts retain their context, inherited navy colors and geometry; buttons continue to use the compact shared indicator.

`public/brand/brand-loading.css` is shared by static startup HTML and React. Startup uses a fixed, centered, pale silver-blue background with subtle CSS waves. The composition is 150px wide on desktop and 136px on small mobile screens. Defaults: 72px icon, 124px wordmark, 150×5px progress track; mobile icon is 64px. Only the progress segment loops, at 1.4 seconds. The logo has a brief entrance and remains stable. Reduced motion disables both entrance and indicator motion.

No simulated percentages, minimum display duration or artificial delay was added. Existing loading state lifetimes, lazy imports and startup recovery own readiness. Static startup failures show the existing retry action and stop the busy indicator. Loading boundaries expose one polite status and localized, visually hidden contextual text.

## Verification and evidence

| Check | Result |
| --- | --- |
| TypeScript `tsc --noEmit` | Passed |
| Changed TypeScript/TSX lint | Passed, no warnings/errors |
| Production `build:bundle` | Passed, including PWA generation |
| Approved master hashes, PNG/ICO sizes, alpha, HTML and manifest paths | Passed: `scripts/validate-arctic-brand.py` |
| Real blocked startup and lazy-route requests | Passed; releasing requests removes loaders without a delay |
| Startup responsive geometry | Passed at 1920×1080, 1600×945, 1440×900, 1280×800, 768×1024, 390×844 |
| Motion, sidebar variants, dark theme, failed startup/retry, favicon responses | Passed: `scripts/test-arctic-loading-browser.py` |
| Inline button pending state | Passed with an intercepted email-code request: button dimensions stay fixed, reduced motion is honored and completion removes the spinner; no email was sent |
| Source-server route screenshots | 28 states passed, no document overflow or uncaught page errors |
| Production screenshots | 24 states passed across Dashboard, IELTS and SAT at six widths, plus public landing/login/register at desktop/mobile |
| Listening completion regression | Passed: final-audio-only 120s review, playlists, errors, repeated endings, current answers, review/unmount and unchanged Reading timer |
| Full `build` | Blocked by existing missing Russian/Uzbek translations for `Search tests...` and `Back to Test Library` |
| Repository lint | 54 errors in unrelated tracked sources; one ignored-file warning. The ordinary recursive lint run was stopped after traversing generated directories; the tracked-source audit inspected 1,126 files |
| `test:exam-flow` | First suite passed; the existing SAT resume assertion expects `/sat/mock/3/run` while current navigation includes `?testId=adaptive-2026-11-02-v1-3`. Listening completion was run independently and passed |

Local evidence is under `output/playwright/brand-refresh/` and excluded from commits:

- `before/` and `after/`: matching desktop/mobile baseline and updated screenshots, plus JSON results.
- `routes/`: 28 completed-content route states and `results.json`.
- `production/`: six-width production captures and `results.json`.
- `loading/`: six startup sizes, expanded/collapsed sidebar, dark theme, route pending, startup error/retry and `geometry.json`.
- `favicon-light-dark.png`: actual 16/32/48px exports on light/dark backgrounds, with enlarged pixel previews for inspection.
- `layout-comparison.json`: comparison of 24 existing boxes. Logo/sidebar box dimensions match; IELTS mobile content height differs between catalog snapshots, so this is not a claim that every data-dependent page height is identical.

The browser tests use synthetic disposable accounts and intercepted API responses. Live OAuth is unavailable in local QA; real payments, live emails, every account/result state and browser tab chrome were not exercised. Favicon declarations and the served PNG bytes were verified. The supplied navy wordmark remains the same color in dark mode; a separately recolored light logo was deliberately not invented. Background waves are lightweight CSS approximations of the reference.

## Task files

Created: `docs/approved-brand-refresh.md`; `public/brand/brand-loading.css`; `public/brand/ivygoo-logo-master.png`; `public/brand/ivygoo-symbol.png`; `public/brand/ivygoo-wordmark.png`.

Modified: `index.html`; `vite.config.ts`; `public/brand/ivygoo-app-icon-master.png`; `public/brand/ivygoo-horizontal.png`; `public/brand/ivygoo-logo.png`; `public/favicon.png`; `public/favicon.ico`; `public/favicon-16x16.png`; `public/favicon-32x32.png`; `public/favicon-48x48.png`; `public/apple-touch-icon.png`; `public/icon-192x192.png`; `public/icon-512x512.png`; `public/icon-maskable-512x512.png`; `public/ivygoo-icon-192.png`; `public/ivygoo-icon-512.png`; `public/og-image-source.svg`; `public/og-image.png`; `scripts/generate-arctic-brand.py`; `scripts/validate-arctic-brand.py`; `scripts/test-arctic-loading-browser.py`; `scripts/test-arctic-pages-browser.py`; `src/components/brand/BrandLogo.tsx`; `src/components/brand/BrandLoader.tsx`; `src/components/brand/brand.css`; `src/components/common/BrandPageLoader.tsx`; `src/components/layout/Sidebar.tsx`; `src/features/companion/CompanionPrompts.tsx`; `src/features/sat/resultReport.ts`; `src/pages/SpinWheel.tsx`; one initialization line in `src/App.tsx`.

Removed obsolete redraws: `public/logo.svg`; `public/brand/ivygoo-horizontal.svg`; `public/brand/ivygoo-loader.svg`; `public/brand/ivygoo-logo.svg`; `public/brand/ivygoo-logo-dark.svg`; `public/brand/ivygoo-logo-light.svg`; `public/brand/ivygoo-symbol.svg`; `public/brand/ivygoo-symbol-monochrome.svg`; `src/components/brand/brand-loader.css`; `src/components/brand/penguin-paths.json`.

Pre-existing unrelated workspace edits, secrets and QA/build artifacts are excluded from the task commit. The earlier `arctic-brand-transformation.md` records a historical identity and is superseded for logo/loading asset details by this report.

Remote-main integration also updates the two logo placements in `src/pages/Landing.tsx` and their existing desktop/mobile size rules in `src/styles/landing-showcase.css`, removing the now-unused `public/brand/ivygoo-hero-logo.svg` redraw. Remote landing content, native scrolling and the latest remote application logic are preserved. Integration was performed in an isolated checkout; the original workspace and its unrelated edits were left intact.
