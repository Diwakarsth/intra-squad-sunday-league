# ISSL 1.6 — consolidated release deployment checklist

For the new tournament format, see SUPER-CUP-SETUP.md. The package includes the 1.6.1 display corrections and the new Super Cup bracket.
This package is built from the saved 1.5 Home-Watch website. It has not been connected to or tested against the live Firebase database. No production records were changed. The old Watch7 1.6 APK is not included or modified.

## Before the single Netlify deployment
1. Download backups for every competition from the current deployed website, and separately record existing Live TV YouTube links. Version 1.5 backups do not include broadcast records.
2. Keep the previous website ZIP and current Firestore security rules backed up. Pause Netlify auto-deploy if the GitHub repository is connected.
3. Extract the candidate ZIP into a new folder. Do NOT upload the ZIP alongside existing site files. The site root contains index.html, app.js, broadcast.js, scoreboard.html, version.json, service worker and assets.
4. Use a separate TEST Firebase project and set its web configuration in firebase-environment.js (ISSL_FIREBASE_OVERRIDE). Use localhost or the test path/host recognized by this file, which otherwise prevents admin writes against production. Do not use a real match or copy private user accounts for testing.
5. Keep fan polls disabled (ISSL_FAN_POLLS_ENABLED = false) until the optional feature is configured and security rules are tested. Normal match controls use the existing document structure; do not replace live rules blindly.

## Test before production
- Open the test website on a phone and laptop, confirm no JS errors and all old pages display.
- Confirm existing IDs, chronological fixture order, week numbering, scores, lineups, historical stats and live streaming links are unchanged.
- In a test competition, run an ordinary match with the old Watch7 APK against the test project if configured to do so. Check website receives a goal, undo and full time. The old production APK may point to the production Firebase project, so do not use it to write test data to production.
- Verify website-only extra time: start a tied match, end regulation, play both extra-time halves, check timer and pause/resume, record goals. Confirm penalty shootout if tied; test early win, sudden death and undo. Confirm standings and player goals are not inflated by shootout kicks.
- Forfeit a scheduled fixture; check opposing team receives a 3–0 win with no individual goals. Test postponed/cancelled/abandoned matches (history remains).
- Create a two-team single-match test tournament; add/remove unused teams, set one fixture and its tie-break rules, verify the champion after completion.
- Confirm player appearances count only completed fixtures with recorded lineups/substitutions, suspension rules and manual overrides, award editing and reports.
- Download full backup and restore on TEST only. Verify gallery references and YouTube links. Restore retains records not included in the backup, and atomically writes up to 450 records.
- Test concurrent writes from two admin clients: a stale website write should reject when fixture/event data has changed. Close the Watch controller before using website-only controls; it cannot enforce a cross-device lease. Reconnect and verify latest server data before changing control.
- Test device PWA refresh and scoreboard URL.

## Optional fan polls
Review bundled firestore.rules against YOUR installed rules; retain any other existing collections and security constraints. Publish only after testing in a separate project. Enable Google sign-in in Firebase Authentication and authorize your website domain. Set ISSL_FAN_POLLS_ENABLED = true only after verification. A poll is manually opened/closed in the expanded fixture. Prediction polls use winner/draw choices and close by kickoff; POTM votes do not alter the official result. One immutable vote per verified account per poll round. Close manually when a match begins; admin must confirm official awards. Do not enable the feature with the old permissive rules.

## Production
Only when staging checks pass, upload the extracted files to GitHub (root) or drag the extracted folder to your Netlify project's manual deployment area, then verify the same production URL. If Netlify deploy credits are limited, do one manual production deploy after GitHub/test verification. Do not attempt a restore unless actual missing data is confirmed. Roll back by redeploying the prior website files (schema additions are retained in Firebase; avoid editing new tie-break fixtures with older website code).
