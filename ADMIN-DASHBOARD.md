# Version 1.6 — Admin Control Center

Sign in and open More → Admin. The new dashboard shows the competition you are managing and the server connection status. Select a competition in the dashboard dropdown before editing.

- **Match Control:** select a fixture. Live shows the scoreboard, relevant match actions, goals and undo. Lineups shows the team sheets and substitutions. Events shows add/edit/remove events and POTM. More contains expandable match rules, extra time, shootout, fixture status/forfeit, recovery/report, and result correction/reset.
- A live goal button opens Events with the correct team filter and returns to Live after the goal is saved. Cancel returns without recording a goal.
- **Competitions:** format, competition details, status, Super Cup qualification and live standings settings; creation and dangerous actions are collapsed.
- **Fixtures:** add, reschedule or edit fixtures.
- **Teams & Players:** participating teams, player management and discipline.
- **Live TV:** choose the fixture, edit the YouTube link and copy the PRISM scoreboard URL.
- **Season Awards, Future Events, Gallery:** open the existing page with its admin editor and an admin-dashboard return link.
- **Backup & History:** full backup/restore and editing history.

Use the existing Watch APK for the same ordinary match functions. New website-only phases (extra time, penalties) still need website controls. Close watch match control before making changes on the website. No production data or Firebase rules have been changed, and no Netlify build has been triggered.

## Test before live use
The automated tests use the real application functions with a stub DOM and in-memory Firestore. They cover dashboard navigation, context, quick goal submission, relevant phase controls, tie-break navigation, broadcast fixture selection, prior Super Cup, Future Events and head-to-head regressions. Static checks confirm all existing element IDs are preserved without duplication. Local browser binaries were unavailable, so check the actual layout on mobile and desktop and the live Firebase connection before a real match. Back up the league before deploying, then refresh/reopen the installed app so the new cache is picked up.
