# Context Lens

Context Lens photographs a book passage, extracts its text on-device, and adds vocabulary, in-book, and real-world context. Authenticated users can save analyzed passages to a private Supabase library.

## Repository layout

- `apps/mobile` — Expo/React Native iOS application
- `apps/backend` — Vercel API for authenticated OpenAI analysis
- `supabase/migrations` — database schema, functions, and row-level-security policies
- `prototype` — early OCR prototype retained for reference
- `docs` — validation and release checklists

## Prerequisites

- Node.js 22
- npm
- Xcode 27 and CocoaPods for local iOS builds
- iOS 16.4 or newer on the target device
- An iPhone with Developer Mode enabled for a local personal build
- Supabase, OpenAI and Vercel projects

## Environment setup

Copy each example file and supply real values. Never commit the resulting `.env` files.

```sh
cp apps/backend/.env.example apps/backend/.env
cp apps/mobile/.env.example apps/mobile/.env
```

The mobile app needs its Supabase URL and anonymous key plus either the local or deployed backend URL. The backend needs OpenAI and Supabase credentials.

Register `contextlens://auth/callback` in Supabase Authentication → URL Configuration → Redirect URLs so magic-link sign-in can return to the app.

## Install and validate

```sh
cd apps/backend
npm ci
npm run validate

cd ../mobile
npm ci
npm run validate
```

`npm run validate` type-checks and runs the complete automated suite. Mobile validation also checks that native packages match Expo SDK 57. The reference prototype remains on SDK 55. Run `npx expo-doctor` in both Expo projects after dependency changes.

## Database

Apply the migrations in `supabase/migrations` to the Supabase project. A fresh project receives the `books`, `notes`, and `annotation_feedback` tables, the `upsert_book` function, and row-level-security policies that restrict records to the authenticated owner.

Before relying on an older manually configured project, compare its schema and policies with the migrations. Existing permissive policies must be removed manually if their names differ from the policies in this repository.

### Upgrade an existing library to 1.1

Apply the library organization migration first and the analysis limit migration second. Verify the live project uses the owner policies and case-insensitive book index in the earlier migrations. Review the migration history before applying SQL to a manually created project. The backend test suite replays the upgrade with synthetic accounts in an isolated PostgreSQL database.

Deploy the backend only after the database exposes `reserve_analysis()` to authenticated users. It checks the verified caller’s 20-request sliding hourly window before the first model call. A rejected request returns 429 with a retry delay. A missing or unavailable counter stops analysis. No Redis credentials are needed.

The iPhone app can still read and save with the previous schema. Refresh Library after migrating to enable editing, stars, sort preferences and custom ordering. New analyses may include a short passage title. Existing notes keep their previews until renamed.

### Library controls

Tap a star to pin a book or a passage inside its book. Tap the ellipsis to edit the book title and shared author, or the individual passage title. Use the sort button for recent, oldest, alphabetical or custom order. Drag a handle within its group to switch to Custom. VoiceOver users can adjust the handle up or down. Changing the sort leaves manual positions and original passage numbers intact.

## Run on a personal iPhone

Use a Release build for daily reading. It embeds JavaScript and can start with the Mac off. Online analysis and the library still need internet access.

1. Sign in to Xcode with your free Apple Account, accept the license and install the iOS components. Enable Developer Mode on the iPhone, unlock it and trust the Mac.
2. Set `EXPO_PUBLIC_API_URL` to the deployed HTTPS backend origin, without a trailing slash. Confirm its `/api/health` returns 200. Use the same Supabase project and account as your existing library.
3. From the repository root, run the following for the first install or after native configuration or dependency changes. Expo can recreate the generated iOS project. Preserve any manual native changes before regenerating.

```sh
cd apps/mobile
npm ci
npx expo prebuild --platform ios --no-install
(cd ios && pod install)
npm run ios:personal
```

4. Select the physical phone and Personal Team. If signing needs attention, open `ios/ContextLens.xcworkspace` in Xcode, select the ContextLens target, enable automatic signing and choose the same team. Keep the bundle ID `com.arsiakh.contextlens`. If iOS reports an untrusted developer, verify your own account under Settings → General → VPN & Device Management → Developer App before trusting it. Keep the phone online for verification.
5. Disconnect the cable, stop Metro and relaunch the app. Follow the [personal release checks](docs/PERSONAL_USE_READINESS.md).

[Free team provisioning expires after seven days](https://developer.apple.com/help/account/basics/about-your-developer-account). To renew, reconnect and unlock the phone, then rerun `npm run ios:personal` from `apps/mobile`. Install over the existing app. You do not need to delete it. Use the same command after JavaScript or public environment changes to refresh the embedded bundle.

The mobile target uses Expo SDK 57, UIKit scenes and iOS 16.4. React Native compiles from source for Xcode 27 compatibility, so the first build takes longer.

## Deployment notes

- Deploy the backend from `apps/backend` only after `npm run validate` passes.
- Confirm `/api/health` returns HTTP 200 after deployment.
- Do not expose `OPENAI_API_KEY` or privileged Supabase credentials in mobile environment variables.
- Increment the iOS `buildNumber` for every uploaded App Store Connect build.
- Review `docs/APPLE_DISTRIBUTION_REQUIREMENTS.md` before TestFlight or App Store submission.

## Known dependency audit limitations

Run `npm audit` separately in each project. Review the affected packages and rerun validation after compatible updates. Avoid forced fixes that downgrade Expo or Vercel tooling. See the [personal baseline](docs/PERSONAL_USE_READINESS.md) for outstanding findings.
