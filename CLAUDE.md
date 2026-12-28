# CLAUDE.md: Playtrace

Explore AI game projects, trace their updates, and share public feedback.

**Live:** playtrace.neorgon.com · **Port:** 8900

## Run

```bash
make serve
```

Then open http://localhost:8900. It must be served over HTTP: the app is ES modules, and `file://` blocks them.

## Architecture

| Module | Lines | Owns |
|---|---:|---|
| `js/neorgon-auth.js` | 1414 | `CLERK_ES_GAPS`, `hostFromPublishableKey`, `readClientUat`, `siteIdFromHost`, `todayUTC` |
| `js/admin.js` | 382 | none |
| `js/neorgon-beacon.js` | 368 | none |
| `js/collection.js` | 283 | `categories`, `categoryChoices`, `categoryLabel`, `stages`, `projectPlatforms` |
| `js/render.js` | 260 | `render`, `renderSourceText`, `renderDetail`, `renderAccount`, `renderSignals` |
| `js/quiz.js` | 210 | `bindQuiz` |
| `js/feedback.js` | 203 | `editKey`, `keepDraft`, `clearFeedback`, `resetFeedback`, `renderFeedback` |
| `js/accounts.js` | 200 | `startAccounts`, `refreshMe`, `syncLocalFavorites`, `prepareFollowing`, `followGame` |
| `js/project.js` | 199 | `storeLabel`, `prepareProject`, `closeProject`, `bindProject` |
| `js/events.js` | 182 | `navigation`, `syncDetail`, `catalogueReady`, `bindEvents` |
| `js/shuffle.js` | 182 | none |
| `js/admin-insights.js` | 161 | `resetInsights`, `initInsights`, `loadInsights` |
| `js/neorgon-dom.js` | 156 | `escHtml`, `debounce`, `throttle`, `clamp`, `uid` |
| `js/neorgon-persist.js` | 151 | `safeGet`, `safeSet`, `safeRemove`, `safeGetJSON`, `safeSetJSON` |
| `js/research-page.js` | 136 | none |
| `js/game-page.js` | 122 | none |
| `js/inline-editor.js` | 116 | `closeInlineEditor`, `openInlineEditor`, `bindInlineEditor` |
| `js/state.js` | 100 | `state`, `restoreLocation`, `saveView`, `loadCatalog`, `loadService` |
| `js/admin-campaign.js` | 96 | `evidence`, `loadQueue`, `loadResearchAdmin`, `resetCampaign`, `initCampaign` |
| `js/feedback-pattern-view.js` | 89 | `loadFeedbackPatterns` |
| `js/game-page-view.js` | 89 | `previewUrl`, `gamePageTitle`, `gameDescription`, `gameStructuredData`, `gamePageContent` |
| `js/discovery-insights.js` | 82 | `renderTechniques`, `renderStores` |
| `js/insight-projects.js` | 74 | `enableProjectArt`, `projectThumb`, `hydrateArt`, `projectRows`, `renderProjectList` |
| `js/showcase-images.js` | 74 | `bindShowcaseImages` |
| `js/favorites.js` | 72 | `createFavoritesStore`, `favorites` |
| `js/project-extras.js` | 72 | `loadExtras`, `closeExtras`, `openQuickImage`, `bindExtras` |
| `js/highlight-view.js` | 67 | `highlightImageHints`, `highlightPanels`, `updateHighlightPanels` |
| `js/showcase-motion.js` | 67 | `bindShowcase` |
| `js/submit.js` | 66 | none |
| `js/admin-highlights.js` | 64 | `resetHighlights`, `loadHighlightsAdmin`, `initHighlights` |
| `js/insight-evidence.js` | 60 | `artRules`, `extractMentions`, `modelReleases` |
| `js/admin-submissions.js` | 59 | `resetSubmissions`, `loadSubmissions`, `initSubmissions` |
| `js/research-schema.js` | 58 | `researchCategories`, `defaultQuestions`, `builtInQuestionnaires`, `validQuestions`, `validAnswers` |
| `js/shuffle-deck.js` | 58 | `createDeck` |
| `js/expectation-followup.js` | 57 | `clearExpectations`, `loadExpectations`, `bindExpectations` |
| `js/shuffle-view.js` | 57 | `genreLabel`, `projectHref`, `announcement`, `sceneMarkup`, `createScene` |
| `js/link-health.js` | 55 | `destinationHost`, `linkStates`, `linkReasons`, `domainForSale`, `linkBroken` |
| `js/quiz-images.js` | 55 | `createQuizImages` |
| `js/feedback-patterns.js` | 49 | `feedbackTopics`, `nextQuestions`, `feedbackReport` |
| `js/home.js` | 49 | none |
| `js/store-insights.js` | 48 | `storeStates`, `priceStates`, `releaseWindow`, `storeListings`, `releaseCalendar` |
| `js/catalog-compact.js` | 46 | `compactGame`, `compactCatalog`, `searchText`, `expandCatalog`, `sameProject` |
| `js/feedback-research.js` | 46 | `experienceLabels`, `responseLabels`, `feedbackEvidence`, `feedbackResearchLeads`, `feedbackEvidenceCsv` |
| `js/maker-combobox.js` | 46 | `syncMakers`, `bindMaker` |
| `js/admin-post-research.js` | 45 | `resetPostResearch`, `loadPostResearch`, `initPostResearch` |
| `js/challenge.js` | 43 | `clearChallenge`, `priceChallenge` |
| `js/neorgon-navigation.js` | 43 | `updateQuery`, `createQueryHistory` |
| `js/insight-trend-chart.js` | 42 | `periodLabel`, `trendChart` |
| `js/catalog-snapshot.js` | 39 | `loadPublicSnapshot`, `loadCurrentCatalog` |
| `js/hosting-charts.js` | 39 | `deviceGroups`, `hostingSlices`, `hostingSliceGames`, `hostingCharts` |
| `js/feedback-research-view.js` | 38 | `researchLeadsMarkup`, `topicEvidenceMarkup` |
| `js/insight-analysis.js` | 38 | `mentionDimensions`, `missingLabel`, `periodKey`, `valuesFor`, `trend` |
| `js/search-select.js` | 37 | `searchSelect` |
| `js/icons.js` | 36 | `icon`, `playLabel`, `playLink`, `relatedSteamLink` |
| `js/rating-control.js` | 36 | `ratingControl` |
| `js/home-rail.js` | 34 | `bindRail`, `bindCardArt` |
| `js/shuffle-wipe.js` | 34 | `finishWipe`, `wipe` |
| `js/release-evidence.js` | 33 | `exactReleaseDate`, `releaseEvidence`, `releaseTimeline` |
| `js/hosting-view.js` | 32 | `renderHosting` |
| `js/post-research-schema.js` | 32 | `researchVersion`, `rubric`, `redactText`, `modelText`, `facetTitles` |
| `js/question-flow.js` | 32 | `questionFlow` |
| `js/api.js` | 29 | `apiConfigured`, `request` |
| `js/dialogs.js` | 29 | `openDialog`, `setOpener`, `bindDialog` |
| `js/weekly-brief-view.js` | 30 | `weeklyBriefView` |
| `js/usage.js` | 27 | `measurementEnabled`, `measure` |
| `js/reddit-score.js` | 26 | `redditScoreBadge`, `bindRedditScoreTooltips` |
| `js/community-insights.js` | 25 | none |
| `js/project-detail.js` | 25 | `completeProject` |
| `js/trace-line.js` | 26 | `traceLine` |
| `js/technique-evidence.js` | 23 | `techniqueRules`, `resourceRules` |
| `js/insight-navigation.js` | 22 | `initInsightNavigation` |
| `js/feedback-review.js` | 21 | `revealReviewSource`, `reviewMarkup` |
| `js/feedback-options.js` | 19 | `feedbackQuestions`, `feedbackOptions`, `feedbackExperiences`, `validChoices` |
| `js/categories.js` | 17 | `DEFAULT_CATEGORIES`, `validCategoryId`, `validateCategories` |
| `js/insight-bars.js` | 17 | `rankedBars` |
| `js/guest-key.js` | 16 | `editKey`, `keyPersists` |
| `js/insight-snapshot.js` | 16 | `collectInsightPages` |
| `js/missing-game.js` | 16 | none |
| `js/search-text.js` | 16 | `loadSearchText` |
| `js/maker-submissions.js` | 15 | `directPost`, `directGame`, `MAKER_SUBMISSION`, `MAKER_NAME`, `submissionPlatforms` |
| `js/app.js` | 14 | none |
| `js/art-fallback.js` | 14 | none |
| `js/link-check-view.js` | 14 | `linkCheckMarkup` |
| `js/neorgon-auth-sites.js` | 14 | none |
| `js/site-footer.js` | 14 | none |
| `js/steam-demo.js` | 14 | `verifiedSteamDemo`, `demoPlayUrl` |
| `js/freshness.js` | 10 | `STALLED_AFTER_MS`, `stalledNotice` |
| `js/title-card.js` | 16 | `titleCard` |
| `js/config.js` | 9 | `CONFIG` |
| `js/alias-redirect.js` | 8 | none |
| `js/page-redirect.js` | 8 | none |
| `js/expectation-options.js` | 7 | `interestOptions`, `expectationOptions`, `expectationTotals` |
| `js/expectation-report.js` | 7 | `expectationReport` |
| `js/project-url.js` | 5 | `projectPath` |
| `js/quiz-page.js` | 5 | none |
| `js/utils.js` | 5 | none |
| `js/favorites-redirect.js` | 3 | none |

Vendored from `packages/neorgon-ui/`, never edit in place; run the sync script instead: `js/neorgon-header.js`, `js/neorgon-footer.js`.

## Data

- `localStorage['neo-auth:dev-key']`
- `data/`: 35 file(s)
- `worker/`: Cloudflare Worker proxy; secrets are `wrangler secret` bindings, never literals

## Conventions

- Zero build step. Plain ES modules loaded by `js/app.js`.
- Header and footer come from the shared kits. Do not add site-local `.neo-footer` or `.header-bar` CSS.
- The fleet guideline is ~500 lines per module; `js/neorgon-auth.js` is already past it. Split when touching it, do not grow it further.

## Gotchas

- The worker answers HTTP 503 for any uncaught D1 error, including the free plan's daily rows-read quota (5,000,000, reset 00:00 UTC). The Pages build reads the whole catalogue and insights from the API, so it used to fail every run after the quota ran out. `scripts/publish-sources.mjs` now retries, then a scheduled run skips with a notice and a push rebuilds from the data already deployed (`PLAYTRACE_API_OUTAGE` in `.github/workflows/pages.yml`).

- Browse and Feedback load `/data/browse-catalog.json`, not the full export: those records have `partial: true`, empty post excerpts no media and shortened descriptions until `completeProject` fills them from `/data/games/<id>.json` (`js/search-text.js` loads the full descriptions when a search starts). A field that cards, search or sorting need must not be dropped in `js/catalog-compact.js`. `public-catalog.json` still has to be published, because the outage rebuild reads it.

- `scripts/landing-pages.mjs` writes the genre and platform pages (`/games/horror/`, `/games/browser/`) and `feed.xml`; a page appears once it has five games. The deploy job sends addresses that are new since the last publish to IndexNow (`scripts/search-updates.mjs`); the key in the repository is public by design.

- Games sent through `/submit/` have no Reddit post. Their post ID is `pt` plus ten characters, `author.url` is the game's own link, and `makerLabel` in `js/maker-submissions.js` decides whether a name gets the `u/` prefix. Anything that asks a Reddit archive about posts must leave these IDs out. The site validates every catalogue page, so publish the site before a worker change that adds a new record shape.

- The look lives in `css/cabinet.css` (tokens, type, stripes, genre colours) and is described in `DESIGN.md`. Page CSS files are linked after it.

- `scripts/shuffle-pool.mjs` writes `/data/shuffle.json` for `/shuffle/`, and `scripts/home-sections.mjs` prerenders the home page below the weekly picks. Both read the catalogue at build time, so neither page adds database reads.

TODO: other non-obvious failures. What broke here before, what looks wrong but is deliberate, what a reasonable change would break.

## Do not touch

- `js/neorgon-*.js` and `css/neorgon-*.css`: vendored kits, regenerated by `packages/neorgon-ui/sync-*.sh`.
