# Portal and Admin Hostinger Deployment

Deploy the existing portal and admin apps as separate Node.js web apps on:

- `portal.infinitysportsjo.com`
- `admin.infinitysportsjo.com`

Keep the current `infinitysportsjo.com` website attached to its existing app. These builds do not run Prisma migrations, deploy Firebase rules/functions, or seed data.

## Build settings

Use the repository root for each app and Node.js 20:

| App | Build command | Start command | Output directory |
| --- | --- | --- | --- |
| Portal | `npm install && npm run build:hostinger:portal` | `node server.js` | `hostinger-output` |
| Admin | `npm install && npm run build:hostinger:admin` | `node server.js` | `hostinger-output` |

Deploy one app per Hostinger website at a time, since the build command writes the selected app to the shared `hostinger-output` directory.

## Runtime environment

Configure these variables on each new Hostinger app. Keep their values in Hostinger, never in Git:

- `DATABASE_URL`
- `FIREBASE_SERVICE_ACCOUNT` or `FIREBASE_SERVICE_ACCOUNT_PATH`
- `PORTAL_INTERNAL_SYNC_LOOP=0` on the portal app so this second portal instance does not start a duplicate background sync worker alongside the already-running app
- `CRON_SYNC_BOOKINGS_SECRET` on the portal app (the existing booking/registration schedulers validate this value themselves)
- `PORTAL_AUTH_USERNAME`, `PORTAL_AUTH_PASSWORD_HASH`, `PORTAL_AUTH_SECRET` on the portal app
- `ADMIN_AUTH_USERNAME`, `ADMIN_AUTH_PASSWORD_HASH`, `ADMIN_AUTH_SECRET` on the admin app
- `NEXT_PUBLIC_MARKETING_ORIGIN=https://infinitysportsjo.com` on the admin app

Use `node scripts/hash-auth-password.js` in an interactive terminal to create a hash without echoing or storing the password. The hash format is `pbkdf2-sha256$310000$<base64url-salt>$<base64url-derived-key>`. Generate a separate random session secret of at least 32 characters for each app. The login routes fail closed until all three app-specific auth variables are present. Leave `NEXT_PUBLIC_APP_BASE_URL` unset so the admin API stays same-origin; leave `PORTAL_INTERNAL_BASE_URL` unset so the portal server uses Hostinger's assigned `PORT` for internal calls.

`FIREBASE_SERVICE_ACCOUNT` must be the existing Infinity Sports service account already authorized for the app's current collections. No Firebase rules, indexes, functions, or data need to be deployed for these app builds.
