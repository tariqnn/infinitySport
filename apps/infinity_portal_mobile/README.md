# Infinity Portal Mobile (Flutter)

The default app connects to the Firebase mirror and inboxes described below. For local development against the portal's shared Neon/Postgres API, set `PORTAL_API_BASE_URL`; this selects the direct API repository instead of Firebase. The API base is the portal site's origin (for example, `http://localhost:3002`), not the `/api/portal` path.

## Hosted tablet app

Open the installed web app at <https://infinity-portal-tablet.web.app/>. Sign in with an existing coach, staff, or admin Firebase account. On Android tablets, open the site in Chrome and choose **Install app** or **Add to Home screen**. On iPad, open it in Safari and choose **Add to Home Screen** from the Share menu. The app uses Firebase directly; it does not call the local portal API.

The app is deployed to the dedicated Firebase Hosting site `infinity-portal-tablet`. Its config is `firebase.hosting.json`; deploy it from this folder with:

```bash
flutter build web --release
firebase deploy --only hosting --config firebase.hosting.json --project infintysports-62c45
```

This config excludes local emulator screenshots and debug artifacts from the public site. Keep the root Firebase Hosting site separate.

## Firebase read/write model

- Reads bookings from `portalBookings`
- Reads booking court config from `portalBookingConfig/current`
- Reads recurring blocked slots from `portalBookingAvailability/current`
- Writes new booking requests to `portalBookingInbox`
- Reads registrations from `portalRegistrations`
- Reads package and canceled-session config from `portalRegistrationConfig/current`
- Writes new registration requests to `portalRegistrationInbox`
- Reads competition registrations from `portalCompetitionRegistrations` (3x3 Teams is a
  filtered/grouped view of the same collection, keyed by `eventId`)
- Reads the company-scoped portal dashboard snapshot from
  `portalDashboardStats/{companyId}`, refreshed by the scheduled Firebase sync.
- Reads company-scoped staff tasks from `portalStaffTasks`; create, status, and delete
  actions use staff-authenticated Firebase callables and update the shared Postgres
  records plus Firestore mirror immediately.
- Reads inventory items from `portalInventoryItems`; create, edit, delete, and stock
  adjustments go to `portalInventoryActionInbox` and are applied to shared Postgres
  records by Firebase Functions.
- Reads classes (with roster IDs) from `portalClasses`; class create/edit/delete and
  enroll/unenroll actions go through `portalClassActionInbox` and are applied to the
  shared Postgres records by Firebase Functions.
- Reads company members from `portalMembers` for the searchable mobile directory and
  active class-enrollment picker, refreshed from Postgres every five minutes. Member
  create and edit requests go through `portalMemberActionInbox` and are applied to
  the shared Postgres records by Firebase Functions.
- Reads company coaches from `portalCoaches`; the same sync refreshes the staff company
  link used to scope Firebase reads to that company.
- Reads budget, invoice, cash-flow, cash-book, and petty-cash records from
  `portalFinanceRows`; mobile member and company invoice creation (including
  line items, academy details, payment plan, and payment metadata), payment
  updates, and supported finance entries go through `portalFinanceActionInbox`
  and update the shared Postgres records.
- Reads the company-scoped shop catalog from `portalShopItems`; create, edit,
  delete, and publish actions go through `portalShopActionInbox` and are applied
  to the shared Postgres catalog by Firebase Functions.
- Reads guest accounts from `guestAccess`; point adjustment history and edits use
  portal staff authenticated Firebase callables backed by the shared Postgres
  point ledger, and account deletion removes guest access and records the shared
  deletion ledger.
- Loads member invoices by registration email through the
  `portalListMemberInvoices` staff-authenticated callable, reading the same
  Postgres receipts as the portal without opening receipt data to unauthenticated
  Firestore clients.

Staff task, class, member, inventory, finance, and shop actions are processed directly
by Firebase Functions, so those writes do not require the portal web server to be running.

## Private no-login APK

Build the personal APK with:

```bash
flutter build apk --release --dart-define=PORTAL_LOCAL_SINGLE_USER_NO_AUTH=true --dart-define=PORTAL_COMPANY_ID=cmkoa0prz0000ysxpt04pywgb
```

This variant signs in silently with Firebase Anonymous Auth, opens the Portal without a
login screen, and reads/writes the cloud mirror and Portal Functions directly. It works
away from the PC wherever the tablet has internet access. The Portal-specific Firestore
rules and callable functions accept any anonymous Firebase identity in this mode, so
anyone who obtains the APK or project configuration can access the same Portal data.
Keep the APK private as requested; do not publish or share it.

The website/portal can keep using Neon/Postgres. Firebase acts as the mobile database, and the portal sync jobs keep both stores aligned.

Firebase Functions process app-origin booking, registration, staff task, class, member,
inventory, finance, and shop actions directly into Postgres. This removes the portal
site's in-process sync dependency for those actions.

## Data migration

From the repo root, backfill existing portal data into Firebase:

- `npm run bookings:backfill:firebase`
- `npm run registrations:backfill:firebase`
- `npm run competitions:backfill:firebase`

Keep the mirror fresh by calling:

- `GET /api/cron/sync-db-bookings?secret=...`
- `GET /api/cron/sync-db-registrations?secret=...`

Both routes use `CRON_SYNC_BOOKINGS_SECRET`.

If you want Firebase Functions to import app-origin mobile writes directly into Postgres, set this Firebase Functions secret and deploy:

- `DATABASE_URL`

## Setup

1. Install Flutter SDK.
2. In this folder run `flutter pub get`.
3. Keep the platform-specific Firebase options in `lib/firebase_bootstrap.dart` aligned with the separate portal app registrations; Android and iOS use `com.infinitysports.portal`.
4. Native config files are under `android/` and `ios/`. Flutter Web uses a separate Firebase Web app registration in `lib/firebase_bootstrap.dart`.
5. Run `flutter run` for Firebase mirror mode, or `flutter run --dart-define=PORTAL_API_BASE_URL=http://localhost:3002` while the portal is running to connect directly to its API during local development. Direct API mode is disabled in release builds because the catch-all API does not enforce staff authorization.

For direct API mode, set the existing company id with `--dart-define=PORTAL_COMPANY_ID=...` when building if the API's company listing is not available. The app never creates a company as a fallback. Production builds must use the deployed portal origin and company id; the optional portal hostname in the Hostinger setup guide is not evidence that a production portal is currently deployed.

When running Flutter Web from a different origin than the portal API, add the exact web origin to the portal server's comma-separated `PORTAL_CORS_ORIGINS` allowlist. Do not use `*`; browser requests use `Content-Type` and `x-company-id`, and the API's preflight handler only permits those headers plus `Authorization`.

**CORS is not authentication.** The portal catch-all API currently has no general staff/admin authentication gate. Do not expose direct API mode or its financial/admin actions on a public origin until the portal's staff identity and permissions are enforced server-side. Firebase anonymous sign-in and `x-company-id` are not staff authorization.

## Notifications

- The app subscribes devices to `infinity_portal_all`.
- Firebase Functions can broadcast booking, registration, and competition registration updates to that topic immediately when Firestore records are created.
- The same Firebase Functions can also write those app-origin records directly into Postgres, so the data shows in the portal even when the portal site is not running.
- The standard build requires a Firebase email/password account whose `users/{uid}.role` is `coach`, `admin`, or `staff`. The private no-login APK uses the anonymous access described above.
- The Portal-specific Firestore rules changed for this private APK. Rules for the companion mobile app's collections were left untouched.
