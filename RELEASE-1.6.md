# Version 1.6 release candidate — implementation and limitations

## Included
- Existing website style and Firebase project, stable competition/fixture IDs; no migration on load.
- Two social icons: Instagram and supplied YouTube channel.
- Editable competition name/full title, description, format, dates, match size, default tie-break; team creation and removal of unused teams; per-fixture official and deciding-match setting. Single-match competitions restrict additional fixtures.
- Website-only extra-time phases, custom planned half length (manual half-end), direct or subsequent penalties, configurable initial kicks, early win and sudden death, undo last kick. Penalties do not add match goals. Existing watch can be used for normal regulation only, subject to testing.
- Scheduled-match forfeit (3–0, no fake scorers), postponed, cancelled and abandoned states. Abandoned match retains history and is not included in standings. Reschedule postponed fixture through fixture manager and return it to scheduled.
- Last-event undo, bounded recent website audit history (150 records), transaction stale-state check for normal league writes, server recovery. No server-enforced one-device lease.
- Editable awards, appearances (completed fixtures with records), head-to-head scores / recent form in selected or all competitions, configurable discipline and manual overrides.
- Fixture report uses browser Print / Save as PDF; no separate PDF generator.
- Broadcast filter/search and full JSON backup of registered competition docs including gallery references, broadcast links and poll data. The actual media files remain external. Restore uses explicit preview/confirmation/recovery backup, retains unrelated records, up to 450 atomic writes.
- Optional fan prediction and POTM voting behind disabled-by-default feature switch; requires reviewed Firebase rules and Google auth.
- Cache version updated; some team/gallery images lazy-loaded.

## Not complete / needs verification
- Group + knockout and knockout fixtures can be managed manually; automatic bracket progression, group-specific standings and seeding are not implemented. Set a championship-deciding fixture explicitly. Only single match and existing league-plus-final have automatic champion display based on their deciding fixture.
- Fan predictions are winner/draw rather than exact score. Votes are aggregated for admin, not public leaderboards. Live Google sign-in and Firestore rules have not been tested, so the flag defaults off.
- Forfeit after match activity needs manual adjudication; this version rejects it to protect existing events. Suspensions calculate from recorded history, with manual corrections for transfers; an override is a fixed remaining count until cleared or edited. Watch cannot enforce the new rules; check team sheet first.
- Audit covers website changes and does not log every watch/config/other collection action; backups include only known registered competition paths, not orphaned documents, login accounts, Cloudinary assets or external recordings.
- No fully verified browser rendering, Firestore production connection, hardware watch, cross-device integration or rules-emulator tests. Local browser executable was absent. The old APK was not updated. Do not deploy directly to production before staging tests. See DEPLOY.md.
- Data and statistics examples in earlier previews were mockups; none were written to production.

## Local verification
Run `node tests/test-v16.cjs` in extracted folder. Real app logic in a stubbed DOM and in-memory Firestore validates startup render, extra time transitions, penalty early winner and sudden death, separate scores, stale-write rejection, forfeit standings, and backup schema. Syntax and duplicate HTML ID checks passed. No real network calls were made.
