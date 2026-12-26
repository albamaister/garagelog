# Technical Debt & Pre-Production Checklist

Deferred items that must not be lost before launch. Tick them off as they are resolved.

## 1. Security & Pre-Production Blockers

- [ ] Set `NODE_ENV=production` in the deployed backend so `PATCH /api/me/tier` is blocked, then remove the dev endpoint completely once RevenueCat + webhooks are live.
- [ ] Replace the sandbox `PaywallModal` / `updateDevTier` flow with real in-app purchases (RevenueCat / Google Play Billing / App Store) during the EAS Development Build phase.
- [ ] Re-enable **Confirm email** in Supabase Auth and configure a custom SMTP provider (Supabase's built-in SMTP has strict hourly limits).
- [x] Reject negative mileage (`< 0`) in `POST /api/vehicles/:vehicleId/maintenance`, matching `PATCH /api/vehicles/:vehicleId/mileage`.
- [x] Make the Free vehicle limit check and the vehicle creation atomic in `POST /api/vehicles` to prevent concurrent-request bypasses.
- [ ] Configure **Sign in with Apple** in Supabase Auth and render an iOS-only Apple button in `frontend/app/login.tsx` (App Store Guideline 4.8 requires it when Google login is offered on iOS; needs an active Apple Developer account).

## 2. Configuration & Tooling

- [x] Update `backend/tsconfig.json` (`"module": "CommonJS"` -> `"Node16"`) so a plain `npx tsc --noEmit` passes without `TS5110`.
- [x] Resolve the deprecated `baseUrl` (`TS5101`) in `frontend/tsconfig.json`, or add `"ignoreDeprecations": "6.0"`.
- [x] Deploy the backend (or reserve a static LAN IP) to stop updating `EXPO_PUBLIC_API_URL` whenever DHCP reassigns the dev PC's IP.
- [ ] Set a real `EXPO_PUBLIC_AMAZON_AFFILIATE_TAG` in `frontend/.env`.
- [ ] Before the first iOS EAS build, replace the `iosUrlScheme` placeholder in `frontend/app.json`, add `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, and enable **Skip nonce check** in the Supabase Google provider.

## 3. Product Polish & Future Architecture

- [ ] Replace the placeholder price `$4.99 / month` in `frontend/constants/translations.ts` with real pricing (or dynamic RevenueCat Offerings).
- [ ] Test back-to-back modal transitions (`VehicleSelector` / `VehicleFormModal` -> `PaywallModal`) on a physical iOS device; add a brief transition delay or a single modal host if iOS drops the second modal.
- [x] Delete the temporary `.m4a` recording files in a `finally` block (`file.delete()`) after `parseMaintenanceAudio()` completes.
- [x] Remove the unused `frontend/constants/vehicles.ts` (`mockVehicles`) once confirmed dead code.
- [ ] Consider migrating `AppContext.tsx` server state to **TanStack Query + Zustand** when adding offline support or instant cached switching across many vehicles.
- [x] Before the next native EAS build, configure the real OdoVoice app icon, splash screen, and `android.adaptiveIcon` in `frontend/app.json` (the current Development Build shows the default blank white icon).
- [x] In the next native EAS build, migrate Google OAuth from `expo-web-browser` to `@react-native-google-signin/google-signin` + `supabase.auth.signInWithIdToken` (removes the `*.supabase.co` domain from Google's consent screen and the Metro `WebCrypto API is not supported` / `plain` PKCE warning).
