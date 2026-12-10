# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

## Frontend environment

Copy `.env.example` to `.env` in `frontend` before starting Vite. The example points to the local backend on port 8000. Set `VITE_API_URL` to the deployed API origin in the frontend build environment, or leave it empty if the frontend and API share an origin. Set `VITE_SUPPORT_WHATSAPP_NUMBER` to the international support number using digits only to display the WhatsApp link. Restart Vite or rebuild after changing these values.

Vite includes `VITE_*` values in the browser bundle. Keep credentials and private keys in the backend environment.

## Google and Apple sign-up

Set `FRONTEND_URL` and `OAUTH_API_URL` in the backend's environment to the public frontend and API origins. Local Google development defaults to `http://localhost:8080` and `http://localhost:8000`. For a separate API origin, set `VITE_API_URL` in the frontend environment before building.

| Provider | Backend environment variables | Redirect URI to register |
| --- | --- | --- |
| Google | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | `<OAUTH_API_URL>/ducconverter/auth/oauth/google/callback` |
| Apple | `APPLE_CLIENT_ID` (Services ID), `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` (contents of the `.p8` key) | `<OAUTH_API_URL>/ducconverter/auth/oauth/apple/callback` |

Keep the provider secrets in the backend environment. Apple requires a registered domain with an HTTPS return URL. The Apple private key may use literal `\n` escapes between lines.

## Conversion uploads and timing

The browser applies the plan file size limit. Set MAX_UPLOAD_MB in the backend environment to lower the plan catalog cap from its default of 25 MB.

## Browser conversion

Convert runs on the user's device. PDF supports editable text or page images in Word according to the plan, plus TXT, HTML, Markdown, and JSON for selectable text. DOCX supports PDF, TXT, Markdown, and HTML text exports. XLSX and CSV/JSON support the compatible spreadsheet and text exports shown in the converter. OCR and legacy DOC/XLS conversion are unavailable with the browser-only converter.

## Subscriptions

Free includes 10 conversions per UTC calendar month and a 5 MB file limit. PDF-to-Word exports contain page images. Pro includes 100 conversions per paid month, a 25 MB file limit, and editable PDF-to-Word for PDFs with selectable text. Enterprise includes 11,000 conversions per period and up to 10 additional members. Each seat reserves 1,000 conversions. Removing a member returns the unused part of their seat to the owner for the current period. The Super Admin’s included Enterprise allowance resets each UTC calendar month. Team owners add or remove members by account email in Profile. DocReshape emails the member after each change. Member conversion history and downloads stay on their own accounts. Free conversions run on standalone MongoDB. Paid checkout and Enterprise seat changes use transactions, so configure a MongoDB replica set or sharded cluster.

Signed-in Free users get one document lock per UTC calendar month. Pro and Enterprise include unlimited locks. Locking runs in the browser, with a separate 25 MB file limit. The API receives an operation ID after successful encryption and records Free usage separately from conversions.

Set these values in the backend environment:

- `PRO_MONTHLY_NGN` defaults to `4500`. Configure a Paystack monthly NGN plan with the same amount.
- `ENTERPRISE_MONTHLY_NGN` defaults to `30000`. Configure a separate Paystack monthly NGN plan with the same amount.
- `PAYSTACK_SECRET_KEY`, `PAYSTACK_PRO_PLAN_CODE`, and `PAYSTACK_ENTERPRISE_PLAN_CODE` configure checkout for each paid plan. Start with a test secret key and plans created in test mode.
- `FRONTEND_URL` sets the public frontend origin for the checkout return page.
- In Paystack, register the public HTTPS API endpoint `/ducconverter/billing/webhook` and use the same Paystack mode as the backend key. The backend verifies webhook signatures from the raw body.
- Set `VITE_API_URL` in the frontend environment when deploying the API on a separate origin.

Use Paystack test cards to verify the initial payment, recurring invoice events, card management, and cancellation before using live credentials.

## Legal pages

The public Privacy Policy and Terms & Conditions are available at `/privacy` and `/terms`. Before publishing, set `VITE_OPERATOR_NAME` to the operator’s legal name, `VITE_OPERATOR_ADDRESS` to its business address, and `VITE_PRIVACY_EMAIL` to a monitored mailbox for privacy and terms requests. These values are public and included in the frontend build. Confirm the deployed account and billing retention periods and service providers, and update the notices to match the deployment.

## Encrypted history

There is one converter at /convert. It requires HTTPS or localhost. Originals are not sent to the server. The usage endpoint receives an operation ID to count successful browser conversions. The encrypted vault at /history holds 20 files, 8 MB of ciphertext, and up to 5 MB per saved file. Larger outputs can be downloaded immediately.

Sign-in opens Convert by default. Users can convert and download files before setting up History. **Save to History** carries the converted file to History, where the user can set up or unlock their vault and save the output. While the vault is unlocked in the current session, subsequent conversions save automatically when they fit the vault limits.

The browser encrypts saved outputs and history details with AES-256-GCM. The vault key is wrapped separately with a browser-derived passphrase key and a randomly generated recovery key. After setup or unlock, users can choose to remember that browser. The non-exportable key stays in the browser and can open History after the same account signs in again. Users can lock and forget a remembered browser from History. Changing the vault passphrase invalidates older remembered keys. At /history/older users can move existing files into the vault. The browser verifies the encrypted copy before requesting deletion of the older one.

The vault passphrase has a 10-character minimum. Change it from encrypted History or Profile. To change it, configure the existing backend SMTP settings (`EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS`, and `EMAIL_FROM`). The app requires a short-lived, one-time email code and the current vault passphrase or recovery key. The vault verification email is tied to the account address at setup or the first time an older vault uses verification. Editing the Profile email does not silently change that vault address. The passphrase change rewraps the existing key, so files and the recovery key stay usable.

## Email verification

New email-and-password accounts must confirm their address with a six-digit code before signing in. Google and Apple signup use the provider’s verified email. The signup code expires in 10 minutes and allows five attempts. Existing accounts keep their access.

Signing in with the correct password or signing up again resumes verification for a pending email. Changing details replaces only the pending record and invalidates the original verification code. With the backend running, pending signups get a reminder every 12 hours and are removed 60 days after the first signup if still unverified. Recipients can stop the automatic reminders from the email. Use **Admin → Pending users** to see their verification and email history and to send a direct message.

## Admin dashboard

The dashboard is at `/admin` and is enabled per backend deployment. Admins can look up account and subscription details and suspend or restore regular accounts. The super admin also manages Admin roles and sees the audit log and promotion email delivery. Admin responses exclude private files and History. Suspension ends existing sessions and keeps Paystack billing in place.

On startup, the backend initializes the registered MongoDB collections and their indexes in the database configured by `MONGO_DB_URL`. With Admin enabled, it seeds the role records, assigns the User role to accounts missing a role reference, and grants Super Admin to the configured owner after email verification. Dashboard reads and pending-user emails work on standalone MongoDB. Admin role changes, suspensions, and restorations require a replica set or sharded cluster.

1. Set `ADMIN_DASHBOARD_ENABLED=true` and configure `SUPER_ADMIN_EMAIL` on the backend.
2. Configure `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_FROM`, and any required `EMAIL_USER` and `EMAIL_PASS` credentials. Set `MAIL_FROM_NAME` for the display name shown on outgoing emails.
3. Start the backend, then complete verification for the configured owner in that environment. Sign in and open **Account → Admin**. The optional `npm run admin:bootstrap -- <existing-user-object-id>` command can set up a trusted active account on a database that already has users.
4. In staging, promote a test account and check **Admin → Audit** for delivery. The worker tries up to five times, with retries after 1, 5, 30, and 120 minutes. Verify account suspension and restoration before enabling the dashboard in production.

Unset the flag and restart to disable the dashboard and its mail worker. Stored roles, audit entries, and suspensions persist.

To provision the first super admin through email and password, sign up with the configured address and enter the six-digit email code. If the account already exists or the code expires, use **Forgot password** to request a new code. Codes expire in 10 minutes and allow five attempts. Completing verification ends previous sessions. Verified Google sign-in and the server bootstrap command are also available on a replica set or sharded cluster. An existing super admin keeps the role if the environment address changes.

To run the admin integration test against a temporary local replica set, set `ADMIN_TEST_MONGOD` to the installed `mongod` executable and run `npm test` from `backend`. Alternatively, set `ADMIN_TEST_MONGO_URI` to a disposable replica-set server. The test creates and drops its own test database.
