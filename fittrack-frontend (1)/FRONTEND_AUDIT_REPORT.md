# FitTrack Frontend Audit Report

## Scope and outcome

The audit covered the existing React pages, routing, local state, persistence, calculations and responsive navigation. The existing layout, colors and technology stack were retained. No backend, database or authentication API was added.

The production build passes. Five automated data tests pass, and the main flows were exercised in a browser using a separate local origin.

## Code and route review

The route definitions in `src/App.jsx` cover the landing, registration, login, onboarding, goal selection, dashboard, food, water, workouts, progress and profile pages. The root opens the dashboard and unknown routes return there. Public pages use a separate layout from the tracker pages.

Shared cards, fields, navigation and progress indicators are in `src/components.jsx`. Pages remain grouped by purpose in `Account.jsx` and `Trackers.jsx`. The data calculations and migration are in `src/data.js`, and `src/store.jsx` owns shared state and persistence. The context and hook are in `src/fitTrackContext.js`. This structure was retained. The main maintainability concern was that historical totals and current records followed different rules.

Vite also reported Fast Refresh invalidations when component modules exported configuration or hooks. Navigation configuration, chart settings and the context hook were moved into small JavaScript modules to keep component exports separate.

## Issues identified and fixed

| Area | Finding | Resolution |
| --- | --- | --- |
| Calorie target | The initial demo used a fixed target that could disagree with the profile and goal. | Removed the override and centralized the BMR estimate, activity factors and goal adjustment. Existing demo data migrates away from the override. |
| Food history | The diary only displayed today, while past calories existed in the weekly summary. | Added a date picker and date-aware editing. Legacy summaries become clearly labeled sample entries. |
| Weekly totals | Falling back to archived totals could make a deleted final entry appear again in history. | Converted legacy summaries once and calculate totals from the remaining records. |
| Missing days | Averages treated unlogged days as zero and charts connected across missing observations. | Averages use logged days and show their count. Charts leave gaps and the daily table marks missing values. |
| Water precision | A 250 ml addition could display as 0.3 L because of rounding. | Display up to three decimal places while keeping the percentage based on the actual volume. |
| Profile and weight | Saving a goal or other profile field also recorded a weight for that day. | Record weight on onboarding or when weight changes. Repeated changes on the same day replace that day's value. |
| Form handling | Whitespace-only names could fail without useful feedback. | Added visible validation for food, workout and profile inputs, plus name length limits. Native numeric bounds remain in place. |
| Deletion | Removing an entry could not be reversed. | Store removed food and workout entries locally and offer an undo action. |
| Navigation | Search could open today's diary for a past food result. Menus could remain open after navigation. | Search opens the matching date, and menus close on navigation, outside clicks or Escape. Mobile navigation also closes on Escape. |
| Persistence | Unreadable saved data could prevent rendering, and storage write failures were silent. | Check the saved data shape before migration and show a warning if browser storage cannot be written. |
| Date changes | An open page could retain yesterday's totals after midnight until refresh. | Refresh the local day on a timer and when the page regains focus or visibility. |

## Calculation details

The demo uses the Mifflin–St Jeor estimate with weight in kilograms, height in centimeters and age in years. The constant is 5 for the male option, −161 for the female option and −78 for the unspecified option. Activity factors are 1.2, 1.375, 1.55 and 1.725. Goals adjust the estimate by −300, 0 or +300 kcal. The result is rounded to the nearest 50 kcal and has a demo minimum of 1,200 kcal.

Food totals sum entry calories by local date. Water input is converted from milliliters to liters and compared with the 3 L target. Workout duration sums session minutes and is compared with the 30 minute target. Weekly views cover the last seven local dates, including today.

These are illustrative calculations for the learning project. They are not individualized medical recommendations.

## Tests performed

### Automated checks

- `npm test` passed all five tests using the built-in Node test runner.
- Checks covered BMR and goal calculations, activity factors, sample totals, legacy migration, deletion and undo, date aggregation, missing days and water precision.
- `npm run build` completed successfully with Vite.

### Browser checks

- Registered a fictional demo profile, completed onboarding, selected a goal and verified the personalized dashboard.
- Added food, edited 400 kcal to 450 kcal, deleted it and verified the total returned to zero. Restored the entry with undo.
- Added a past-date food entry and verified it through the date picker, weekly breakdown and search.
- Added 500 ml and then 250 ml of water and verified 0.75 L and 25% of the target.
- Added and deleted a 25 minute workout and verified the daily duration.
- Changed weight and goal in the profile, refreshed the browser and confirmed the saved values. Checked the weight and water in progress history.
- Navigated the landing, login, registration, onboarding, goal, dashboard, tracker, progress and profile routes. Verified the demo login flow.
- Visually checked desktop, tablet and mobile dashboard layouts at 1440, 820 and 390 pixels wide. Checked mobile navigation and desktop links.
- The browser console showed no errors or warnings at the final check.

## Remaining limitations

- Registration replaces the current local demo. Login opens the current demo using any valid email and nonempty password. Passwords are not saved.
- Data belongs to one browser origin. There is no account synchronization or cross-device storage.
- Removed entries remain in local storage for undo until restored or the demo data is cleared or replaced.
- Legacy summaries are converted into labeled sample entries because the original meal details were unavailable.
- The workout tracker shows today's sessions. Weekly history includes earlier sessions in the totals.
- Browser storage can be cleared or unavailable. If writes fail, the page warns that changes may be lost.

## Final build status

**Passed.** The production build and all five data tests succeeded. No backend development was started.
