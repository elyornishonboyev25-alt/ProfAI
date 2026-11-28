# Midnight Navy Liquid Glass delivery

The existing ivyGoo interface now uses a central navy and silver-blue material system. The work changes presentation, including feature CSS, utility accents, charts, shadows and shared controls. Existing layouts, navigation, content, authentication, APIs, exam timing, scoring, saved attempts, billing and original brand assets are preserved.

## Design foundation

`src/styles/midnight-navy.css` is loaded after the existing shared themes. Tailwind `primary` and `ivy` palettes resolve to the same RGB tokens and retain opacity modifiers.

| Group | Tokens and values |
| --- | --- |
| Navy | `--ivy-navy-950` #0B1424, 900 #101A2B, 850 #152236, 800 #1B2B43, 700 #263B53, 600 #354E6B, 500 #425B76 |
| Blue | `--ivy-blue-700` #254C80, 600 #37659C, 500 #527EB5, 400 #7EA4D4, 300 #A9C3E5 |
| Canvas | `--ivy-background` #E4EBF8, light #F1F5FC, medium #DCE5F5, deep #CEDBF0 |
| Text | primary #0B1428, secondary #344968, muted #586D89, inverse white |
| Semantics | success #16835D, warning #C58A25, error #C83C48, info #37659C |
| Glass | light/medium/subtle alpha surfaces, border and input-line tokens |
| Shape | 8/12/16/24/30px radii and full pill radius |
| Depth | shared card, hover, elevated and navy shadows; card/nav/elevated blur tokens |

Four reusable materials provide frosted cards (`--ivy-frost`), elevated floating surfaces (`--ivy-elevated`), primary navy controls (`--ivy-navy-material`) and large navy panels (`--ivy-navy-panel`). Existing legacy token APIs resolve to these materials. Atmospheric gradients, reflective borders and internal highlights provide depth without new bitmap assets. Catalog cards and nested surfaces avoid repeated backdrop sampling. Reduced motion, reduced effects, reduced transparency, missing backdrop-filter support, forced colors and the existing dark preference have explicit fallbacks.

## Migration and exceptions

The source audit covered 689 CSS/TS/TSX files and 78 route declarations. Decorative red, rose, pink, purple and indigo accents were reviewed across shared components, dashboards, IELTS/SAT, admissions, account/profile, premium/billing, classes, community, vocabulary, study tools, owner/admin and authentication. Source illustrations and data files were excluded from color rewriting.

The initial migration replaced 2,391 decorative CSS declarations and 880 utility-bearing lines; further passes refined inline chart/shadow literals and mixed semantic controls. These are audit-pass counts, rather than a claim that every declaration became a separate committed line.

Original logo colors, incorrect answers, errors, invalid inputs, destructive actions, urgent timers, recording indicators, grammar annotations, difficulty distinctions, meaningful opposing-team colors and premium/medal gold remain independent. Shared legacy accent variables were separated from incorrect/error state references so the navy migration cannot silently turn those states blue. The language globe's outer and inner pink surfaces were explicitly overridden.

## Validation

| Check | Result |
| --- | --- |
| TypeScript `tsc --noEmit` | Passed |
| Production `vite build` | Passed, exit 0; 3,809 modules transformed |
| Build prerequisite catalog checks | Branding, translations, articles, Writing, Speaking, Reading, Listening, SAT assets/banks/adaptive/math and vocabulary passed |
| Browser matrix | 112 route/viewport states passed with no document overflow or page JavaScript errors |
| Refinement pass | 15 additional route/viewport states passed; no decorative red controls detected in the authenticated Dashboard/IELTS/SAT/account samples |
| Interaction checks | Sidebar collapse/expand, selected navigation, keyboard focus, dark preference and reduced effects passed |
| Listening audio completion suite | Passed: final audio, 120-second review, playlist handling, failures, repeated end, latest answers, review, unmount and unchanged Reading timer |
| SAT resume suite | Passed |
| Frontend lint | 12 errors in 10 files; compared using ESLint against the initial source snapshot and all messages are identical |
| Repository lint | Fails with 536 errors after excluding generated output; includes unrelated backend/scripts/bundled code. No lint-clean claim is made |
| Unified exam-flow suite | Existing failure reproduced on the initial snapshot: expects `/sat/mock/3/run`, actual includes `?testId=adaptive-2026-11-02-v1-3`. Earlier delete/draft and resume/fresh-start checks pass |

Major areas were captured at 1920x1080, 1600x945, 1440x900, 1280x800, 768x1024 and 390x844. These include Dashboard, IELTS library, SAT library, account, profile, premium, classes, admissions, vocabulary, community and AI Tutor. Public landing/login/register were captured at desktop and phone sizes. Screenshots were visually inspected for Dashboard, IELTS mobile, SAT desktop, authentication and dark mode, with multiple refinement passes.

The QA browser uses a synthetic account and intercepted API fixtures. No production account, payment, email, subscription or learner data was changed. The full matrix used the application as served locally. The focused refinement pass additionally loaded the exact final foundation CSS to avoid the isolated development server's disabled file watcher.

## Browser route samples

- `/`
- `/about`
- `/academic-skills`
- `/account`
- `/admission`
- `/admission/lessons`
- `/admission/matches`
- `/admission/shortlist`
- `/admission/universities`
- `/ai-tutor`
- `/articles`
- `/community`
- `/dashboard`
- `/does-not-exist`
- `/ielts`
- `/ielts/listening`
- `/ielts/listening/tests`
- `/ielts/reading`
- `/ielts/reading/tests`
- `/ielts/speaking`
- `/ielts/speaking/tests`
- `/ielts/tests`
- `/ielts/writing`
- `/ielts/writing/tests`
- `/leaderboard`
- `/learning-center`
- `/learning-center/join/visual-qa`
- `/login`
- `/mock/ielts`
- `/mock/ielts/full-mock-1`
- `/owner`
- `/podcast`
- `/premium`
- `/profile`
- `/register`
- `/sat`
- `/sat/calculator`
- `/sat/hard-questions`
- `/sat/in-process`
- `/sat/mocks`
- `/sat/question-bank`
- `/shadowing-lab`
- `/speaking-community`
- `/speaking-lab`
- `/test/listening/ielts-listening-1`
- `/test/reading/reading-roadmap-full-2`
- `/vocabulary`
- `/vocabulary/articles`
- `/vocabulary/ielts`
- `/vocabulary/my-words`
- `/vocabulary/sat`
- `/writing-lab`

## Local evidence and limits

Screenshots and JSON results are local QA artifacts under `tmp/navy-transformation/browser-final/` and `tmp/navy-transformation/browser-refined/`. Main examples are `dashboard-1600.png`, `ielts-tests-390.png`, `sat-mocks-1600.png`, `public-login-1600.png`, and `dashboard-dark-1600.png`. Audit logs, baseline comparison and build/lint outputs are also in `tmp/navy-transformation/`. Generated artifacts are excluded from the commit according to repository instructions.

The supplied attachment contained the written brief, but no reference images were available. A pixel comparison against those references was therefore unavailable. All route declarations were inspected in source; authenticated owner-only content, every dynamic result/detail state, live OAuth, payments, voice services and a full end-to-end exam submission were not exercised in the browser fixture run. A complete screen-reader/contrast certification and device performance benchmark were not performed. Existing bundle size and static/dynamic import warnings remain.

Pre-existing and concurrent unrelated workspace edits are preserved. For overlapping files, only matching presentation changes were reconstructed against HEAD; unrelated user changes and untracked legacy theme files are not included in this commit.

The initial normal push was rejected because branch histories diverged. Publication was subsequently prepared by replaying only the two design commits onto the latest remote main in an isolated checkout, retaining remote functionality and excluding unrelated local history. This avoids force pushing or changing the original working files.

## Files created or modified for this task

- `docs/midnight-navy-transformation.md`
- `scripts/test-midnight-navy-browser.py`
- `src/App.tsx`
- `src/components/Footer.tsx`
- `src/components/IELTSReadingInterface.tsx`
- `src/components/IELTSWritingFullTestInterface.tsx`
- `src/components/IELTSWritingTestInterface.tsx`
- `src/components/ListeningDiagram.tsx`
- `src/components/LoadingSpinner.tsx`
- `src/components/Navbar.tsx`
- `src/components/NotesPanel.tsx`
- `src/components/QuestionNavigation.tsx`
- `src/components/SplitScreen.tsx`
- `src/components/WritingResultModal.tsx`
- `src/components/achievements/AchievementCelebration.tsx`
- `src/components/achievements/BadgeShelf.tsx`
- `src/components/achievements/SkillBadge.tsx`
- `src/components/achievements/achievements.css`
- `src/components/admission/university-matcher.css`
- `src/components/admission/universityLogos.tsx`
- `src/components/ai/AIChatWindow.tsx`
- `src/components/ai/CoachMascot.tsx`
- `src/components/ai/FloatingAIAssistant.tsx`
- `src/components/ai/LiveVoiceTranscript.tsx`
- `src/components/ai/NovaLearningNotes.tsx`
- `src/components/ai/NovaLessonBoard.tsx`
- `src/components/ai/NovaMemoryCard.tsx`
- `src/components/ai/TalkOverlay.tsx`
- `src/components/ai/ai-tutor-workspace.css`
- `src/components/ai/coach-studio.css`
- `src/components/ai/nova-editor.css`
- `src/components/ai/nova-glass.css`
- `src/components/ai/nova-lesson.css`
- `src/components/ai/nova-study.css`
- `src/components/articles/ArticleCover.tsx`
- `src/components/auth/AuthShowcasePanelV2.tsx`
- `src/components/auth/DeviceAccessPanel.tsx`
- `src/components/auth/PasswordRecoveryDialog.tsx`
- `src/components/auth/PremiumRoute.tsx`
- `src/components/catalog/catalog-score.css`
- `src/components/common/BrandPageLoader.tsx`
- `src/components/common/ErrorBoundary.tsx`
- `src/components/common/XpNotification.tsx`
- `src/components/dashboard/TargetBandCard.tsx`
- `src/components/diagnostic/GuestDiagnosticInvitation.tsx`
- `src/components/fx/AnimatedBar.tsx`
- `src/components/fx/BrandIcon.tsx`
- `src/components/fx/Burst.tsx`
- `src/components/fx/FeatureSticker.tsx`
- `src/components/fx/ProgressRing.tsx`
- `src/components/fx/XPGem.tsx`
- `src/components/ielts/AnswerEvidencePane.tsx`
- `src/components/ielts/AssessmentPending.tsx`
- `src/components/ielts/ImprovedResponse.tsx`
- `src/components/ielts/ReviewPracticeLink.tsx`
- `src/components/ielts/full-mock-intro.css`
- `src/components/ielts/full-mock-results.css`
- `src/components/landing/ReviewModeration.tsx`
- `src/components/landing/SilverObjects.tsx`
- `src/components/layout/NotificationsBell.tsx`
- `src/components/layout/TopNavigation.tsx`
- `src/components/layout/notifications.css`
- `src/components/leaderboard/LeaderboardAvatar.tsx`
- `src/components/premium/PremiumFeatureLock.tsx`
- `src/components/premium/PremiumGate.tsx`
- `src/components/profile/AccountDevices.tsx`
- `src/components/profile/learner-level.css`
- `src/components/sat/PracticeQuestion.css`
- `src/components/sat/SATFormulaSheet.css`
- `src/components/sat/SATModuleReview.css`
- `src/components/sat/SATModuleTransition.css`
- `src/components/sat/SATNotes.tsx`
- `src/components/sat/SATQuestionModal.css`
- `src/components/sat/SATResultsPro.css`
- `src/components/sat/SATReview.css`
- `src/components/sat/SATTextHighlights.tsx`
- `src/components/shadowing/ShadowingPlayer.tsx`
- `src/components/speaking/ExaminerSession.tsx`
- `src/components/speaking/MicVisualizer.tsx`
- `src/components/speaking/NicknameGate.tsx`
- `src/components/speaking/SpeakerDirectory.tsx`
- `src/components/speaking/SpeakingResult.tsx`
- `src/components/speaking/sections/AiCoach.tsx`
- `src/components/speaking/sections/IeltsSpeaking.tsx`
- `src/components/speaking/sections/Progress.tsx`
- `src/components/support/OwnerReportInbox.tsx`
- `src/components/support/ReportConversation.tsx`
- `src/components/support/ReportIssueModal.tsx`
- `src/components/vocab/IeltsVocabularyStudio.tsx`
- `src/components/vocab/SaveWordButton.tsx`
- `src/components/vocab/VocabularyLanguage.tsx`
- `src/components/vocab/WordLookupLayer.tsx`
- `src/components/vocab/WordLookupModal.tsx`
- `src/components/vocab/activities.tsx`
- `src/components/writing/MobilePhoneSalesChart.tsx`
- `src/components/writing/SpainVisitorAgeCharts.tsx`
- `src/components/writing/SuppliedWritingCharts21to30.tsx`
- `src/components/writing/SuppliedWritingCharts6to14.tsx`
- `src/components/writing/WritingScoreExplanation.tsx`
- `src/components/writing/WritingSubmissionPending.tsx`
- `src/components/writing/writing-workspace.css`
- `src/features/billing/billing.css`
- `src/features/billing/membership.css`
- `src/features/billing/plans.css`
- `src/features/billing/premium-experience.css`
- `src/features/billing/promo.css`
- `src/features/companion/companion.css`
- `src/features/launchGift/launch-gift.css`
- `src/features/learningCenter/AssignmentsView.tsx`
- `src/features/learningCenter/ClassCoverEditor.tsx`
- `src/features/learningCenter/GroupsView.tsx`
- `src/features/learningCenter/LeaderboardView.tsx`
- `src/features/learningCenter/OverviewView.tsx`
- `src/features/learningCenter/StudentDetailView.tsx`
- `src/features/learningCenter/StudentsView.tsx`
- `src/features/learningCenter/TeacherNotesPanel.tsx`
- `src/features/learningCenter/TeamView.tsx`
- `src/features/learningCenter/components.tsx`
- `src/features/learningCenter/learning-center.css`
- `src/features/learningCenter/portal.css`
- `src/features/productRelease/nova-release.css`
- `src/features/sat/resultReportStyles.ts`
- `src/index.css`
- `src/main.tsx`
- `src/pages/AccountProfile.tsx`
- `src/pages/Admission.tsx`
- `src/pages/AdmissionLessons.tsx`
- `src/pages/AdmissionUniversity.tsx`
- `src/pages/AiCoach.tsx`
- `src/pages/ArticleReader.tsx`
- `src/pages/ArticlesVocabulary.tsx`
- `src/pages/Dashboard.tsx`
- `src/pages/GuestDiagnostic.tsx`
- `src/pages/IELTSSpeakingTest.tsx`
- `src/pages/IELTSWritingTest.tsx`
- `src/pages/LearningCenterJoin.tsx`
- `src/pages/MockIELTS.tsx`
- `src/pages/MyWordsVocabulary.tsx`
- `src/pages/NotFound.tsx`
- `src/pages/Onboarding.tsx`
- `src/pages/OwnerDashboard.css`
- `src/pages/OwnerDashboard.tsx`
- `src/pages/Podcast.tsx`
- `src/pages/Profile.tsx`
- `src/pages/PublicProfile.tsx`
- `src/pages/Results.tsx`
- `src/pages/ResultsReview.tsx`
- `src/pages/SATCalculator.tsx`
- `src/pages/SATHardQuestions.css`
- `src/pages/SATHardQuestionsSilver.css`
- `src/pages/SATMockRun.tsx`
- `src/pages/SATQuestionBank.css`
- `src/pages/SATQuestionBankRun.css`
- `src/pages/SATQuestionBankRunSilver.css`
- `src/pages/SATResultReview.tsx`
- `src/pages/SharedResult.tsx`
- `src/pages/SpeakerProfile.tsx`
- `src/pages/SpinWheel.tsx`
- `src/pages/TestInterface.tsx`
- `src/pages/TestRunner.tsx`
- `src/pages/Vocabulary.tsx`
- `src/pages/VocabularyActivity.tsx`
- `src/pages/academic-skills.css`
- `src/pages/admission-home.css`
- `src/pages/admission-lessons.css`
- `src/pages/admission-universities.css`
- `src/pages/admission-university.css`
- `src/pages/mock-ielts-run.css`
- `src/pages/mock-ielts.css`
- `src/store/speakingStore.ts`
- `src/styles/account-profile.css`
- `src/styles/admission-roadmap.css`
- `src/styles/articlesArena.css`
- `src/styles/assessment-studio.css`
- `src/styles/auth-access.css`
- `src/styles/auth-cinema.css`
- `src/styles/auth-showcase.css`
- `src/styles/catalog-glass-finish.css`
- `src/styles/community.css`
- `src/styles/dashboard-glass.css`
- `src/styles/device-access.css`
- `src/styles/educational-library.css`
- `src/styles/exam-catalog.css`
- `src/styles/exam-flow.css`
- `src/styles/gmail-access.css`
- `src/styles/ielts-exam-workspace.css`
- `src/styles/ielts-focused-workspace.css`
- `src/styles/ielts-results.css`
- `src/styles/ielts-source-paper.css`
- `src/styles/ielts-vocabulary.css`
- `src/styles/ivygoo-glass.css`
- `src/styles/landing-arena.css`
- `src/styles/landing-showcase.css`
- `src/styles/leaderboard.css`
- `src/styles/liquid-completion.css`
- `src/styles/liquid.css`
- `src/styles/midnight-navy.css`
- `src/styles/mistake-labs.css`
- `src/styles/mobile-auth.css`
- `src/styles/my-results.css`
- `src/styles/my-vocabulary.css`
- `src/styles/podcast-library.css`
- `src/styles/reading-exam-typography.css`
- `src/styles/referral-card.css`
- `src/styles/responsive-workspace.css`
- `src/styles/speaking-calls.css`
- `src/styles/speaking-hub.css`
- `src/styles/speaking-zone-minimal.css`
- `src/styles/spin-wheel.css`
- `src/styles/test-vocabulary.css`
- `src/styles/vocabulary-practice.css`
- `src/styles/workspace-material.css`
- `src/styles/workspace-refinement.css`
- `tailwind.config.js`
- `vite.config.ts`
