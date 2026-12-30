# CalorieMate mobile (Expo, Android and iOS)

Put this `mobile/` folder at the root of the web repository. See `ARCHITECTURE.md` for the design.

## Status

Not yet installed, built or run on a device. Only the pure helpers are unit tested, and the source was checked against placeholder library types. Expect to fix some type or version errors in step 3.

The patch also excludes `mobile/` from the web app's TypeScript build, so apply it before committing this folder to the branch Vercel deploys.

## 1. Backend (once)

From the web repository root, on a branch:

```bash
git apply mobile/backend-patch/mobile-api.patch
```

Deploy to a Vercel preview, check that the website still signs in and logs a meal, then promote. If the preview has Vercel deployment protection, the phone cannot reach it, so test the API against production or turn protection off for the preview.

## 2. Supabase dashboard

- Authentication → URL Configuration → add redirect URL `caloriemate://**` (keep the web entries). For Expo dev builds also add `exp+caloriemate://**`.
- Email templates: links must use `{{ .ConfirmationURL }}`. A template that hard-codes the website address opens the web instead of the app.
- Google uses your existing provider; no new Google client is needed for this browser-based flow.
- iOS: enable the Apple provider with the bundle ID as a client ID, then set `EXPO_PUBLIC_ENABLE_APPLE_SIGN_IN=true`.

## 3. Run

Needs Node 22.13 or later.

```bash
cd mobile
cp .env.example .env     # fill in the three public values
npm run setup            # installs versions that match the Expo SDK
npm run typecheck
npm test
npm run doctor
npx eas-cli@latest build --profile development --platform android
npm start
```

Use a development build, not Expo Go: the `caloriemate://` sign-in links need it.
Commit the `package.json` and `package-lock.json` that setup produces.

## 4. Release

Set the final bundle ID in `app.config.ts`, then:

```bash
npx eas-cli@latest init
# add the EXPO_PUBLIC_* values as EAS environment variables (preview, production)
npx eas-cli@latest build --profile production --platform all
npx eas-cli@latest submit --platform android
npx eas-cli@latest submit --platform ios
```

You need an Apple Developer account and a Google Play Console account. Both stores ask for a privacy policy URL and data-safety answers (health data, photos sent to an AI provider). Google Play also asks for a web page where users can request account deletion. Replace the placeholder icons in `assets/` if you have brand art.

## Device test checklist

- [ ] Sign up, confirm by email link, onboard
- [ ] Existing web user signs in and skips onboarding
- [ ] Google (both platforms) and Apple (iOS) sign-in
- [ ] Password reset link opens the app
- [ ] Session survives force-quit
- [ ] Camera and gallery recognition, edit, confirm; deny camera permission
- [ ] Search, edit portion, delete; totals match the website
- [ ] Water, weight, progress, assistant
- [ ] Airplane mode shows errors with retry
- [ ] Delete a test account
