# Version 1.6 — Editable Future Events

1. Deploy this website package and open the updated website.
2. Sign in as league admin. Open **More → Future Events**, or use **Manage Future Events** in Competition Management.
3. Choose **Edit** on any existing entry to update its event/tournament name, date (including a date range), icon and details. Choose **Save event**.
4. Use **Add event** for a new announcement, or **Remove event** to remove one after confirmation.
5. Visitors see the saved announcement list; they cannot edit it. An online, verified Firestore connection is required to save. If another device edits the list concurrently, close the editor and reopen the current entry.
6. Future Events announcements are independent of official competition dates, fixtures and match records. To reschedule an actual match, use Fixture Manager. To rename or change the official competition title or dates, use Competition Management.

The original event list remains unchanged until an admin makes an explicit edit. Announcements are stored with stable IDs in league/config.futureEvents. The full backup already includes the configuration document. Existing Firestore project, rules and watch APK are unchanged. Do not replace existing Firebase rules just for this feature.

Local JavaScript regression tests passed, including authorization checks, stale-write protection, preservation of competition data, and escaped public display. Testing against live Firebase and a physical browser is still required.
