# Personal iPhone baseline

Candidate reviewed on December 22, 2026. Reserve `v1.0.0-personal` for the verified commit on main. Keep later feature work on separate branches.

## Reproduce the build

Follow the [Release install and renewal instructions](../README.md#run-on-a-personal-iphone). The candidate uses Node 22, Expo 57.0.34, React Native 0.86.3, Xcode 27.3, iOS 16.4 or later and bundle ID `com.arsiakh.contextlens`. Marketing version 1.0.0, iOS build 1. The reference prototype uses Expo 55.0.32.

## Checks completed

- Backend, mobile and prototype validation passed. Expo Doctor passed 21 checks for mobile and 20 for the prototype.
- A signed iOS 27 simulator Release launched to Sign In using its embedded JavaScript. Disabling signing caused a SecureStore Keychain error, so keep normal simulator signing enabled.
- The signed Release compiled and installed over the existing iPhone 13 app on iOS 27.2.1. The device was included in the profile and its team and app identifiers matched. Installation alone does not verify launch or session persistence.
- A fresh Expo prebuild reproduced the quoted React Native bundle command. This allows Release builds to run in checkout paths containing spaces.
- The network regression test simulates a failed analysis, clears the camera state, retries and checks the submitted text, title and author against the original request.
- The configured Vercel deployment returned 200 for health and 401 for an unauthenticated analysis request. These probes do not exercise a paid model request.
- All three migrations applied in order to an isolated PostgreSQL instance with simulated Supabase roles. Anonymous library access was denied. Two users could not read one another’s rows, change the other user’s book or delete the other user’s note. The composite foreign key rejected a note linked to another owner’s book.

## Outstanding service checks

- [ ] **Live Supabase** — Anonymous REST selects returned HTTP 200 with zero rows on all three tables. The library migration revokes anonymous privileges on books and notes. Verify the live grants, policies, constraints and migration history before assuming they match. Empty results alone do not establish isolation. Use the read-only queries below in the project SQL editor. Verify owner checks use `auth.uid() = user_id` and inspect any extra permissive policies. Test with two real accounts before signing off.
- [ ] **OpenAI** — Check current project usage, budget thresholds and notification recipients in the owner dashboard. The server allows 20 analysis requests per user in a sliding hour. Model fallback can make multiple calls per request. This limit does not cap monthly spending.
- [ ] **Dependencies** — After compatible fixes, npm audit reported 12 high and 2 moderate findings for mobile, 5 high and 4 moderate for the backend, and 12 high and 3 moderate for the prototype. No critical findings remained. Review the Expo dependency paths through plist and minimatch, and Vercel tooling including undici, before the next upgrade. Do not force framework downgrades.

```sql
select version from supabase_migrations.schema_migrations order by version;
select relname, relrowsecurity, has_table_privilege('anon', oid, 'select') as anon_select
from pg_class where relnamespace = 'public'::regnamespace
  and relname in ('books', 'notes', 'annotation_feedback');
select tablename, policyname, roles, cmd, qual, with_check from pg_policies
where schemaname = 'public' and tablename in ('books', 'notes', 'annotation_feedback');
select pg_get_constraintdef(oid) from pg_constraint
where conrelid = 'public.notes'::regclass and contype = 'f';
select pg_get_functiondef('public.upsert_book(text)'::regprocedure);
```

## Physical phone acceptance record

Record the commit, device, iOS version, date and any failures. Check off only observed results on the same Release build.

- [ ] Cold launch with the Mac off. Confirm the icon and splash match, with no preview button or latency overlay.
- [ ] Sign in, photograph a page, compare OCR with the original and check the warning on a passage over 2,000 characters.
- [ ] Go offline before analysis. Reconnect and retry without retaking the photo. Verify useful results and open vocabulary, in-book and real-world annotations across sample pages.
- [ ] Save a passage. Force-close and reopen the app. Verify the session, book, exact text and annotations return.
- [ ] Reinstall over the existing app using the same team and bundle ID. Sign in to the same account if necessary and reopen the saved passage. Avoid deleting unsynced local data.

Once these checks and GitHub validation pass, merge the reviewed branch, verify main and tag the passing commit. Keep App Store work separate.
