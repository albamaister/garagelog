# OdoVoice — Copilot Project Instructions

OdoVoice is a cross-platform mobile vehicle maintenance app focused on extreme simplicity, voice/AI logging, proactive preventive reminders, and Freemium monetization (subscription + contextual affiliate links + PDF export).

## Repository Structure
- `backend/`: Node.js + Express + TypeScript + Prisma + Supabase PostgreSQL + Supabase Auth (token validation) + Google Gemini API.
- `frontend/`: Expo (React Native) + Expo Router + TypeScript.

## Tech Stack & Hard Environment Constraints
- **OS / Test Device:** Windows 11 development machine, Android physical test device (Pixel 10 Pro).
- **Backend runtime:** Node.js v24. Run strictly with `npx tsx src/index.ts`. **NEVER** use or suggest `ts-node` (incompatible with Node 24).
- **ORM / Database:** Prisma v5 (`prisma@5`) connected to Supabase PostgreSQL. **NEVER** upgrade to Prisma 8 RC or `@prisma/composer`.
  - On Windows, stop the running backend before executing `npx prisma db push` or `npx prisma generate` to avoid file-lock errors.
  - All `public` tables in Supabase have Row-Level Security (RLS) enabled with no public policies (Express + Prisma accesses DB via `DATABASE_URL`). If adding a new Prisma model, remind the user to enable RLS on the new table in Supabase SQL Editor.
- **AI SDK:** `@google/generative-ai` using `GEMINI_API_KEY` from `backend/.env` (keep `import 'dotenv/config'` on line 1 of `backend/src/index.ts`). Keep the model name in the `GEMINI_MODEL` constant; do not switch to OpenAI.
- **Backend networking:** Express must listen on `'0.0.0.0'` (`PORT = 3000`) so the physical phone can reach it over LAN.
- **Frontend runtime:** Expo SDK 58 with Expo Router (`app/` directory with `(tabs)` route group).
  - **NEVER** downgrade or change the `expo` SDK version unless explicitly asked.
  - Install Expo/RN packages with `npx expo install <pkg>` (append `-- --legacy-peer-deps` if npm throws `ERESOLVE`).
  - Do **NOT** create `babel.config.js` (not needed in this Expo setup).
  - **Native testing runs on an EAS Development Build** (not Expo Go): start Metro with `npx expo start --dev-client` (or `npm run start:dev`). Android package / iOS bundle identifier: `com.albamaister.odovoice`; deep-link scheme: `odovoice://`. Build profiles live in `frontend/eas.json` (`development` and `preview` produce an APK). `expo-dev-client`, `expo-notifications`, and `@react-native-google-signin/google-signin` are pre-installed for local notifications and native Google Sign-In; adding any new native module requires a new EAS build.
  - Use `useSafeAreaInsets` from `react-native-safe-area-context` for screen top/bottom spacing instead of React Native's `SafeAreaView`.
  - API base URL comes from `process.env.EXPO_PUBLIC_API_URL` in `frontend/.env`. Supabase config comes from `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
  - The HTTP client lives in `frontend/service/api.ts` (singular). Every request sends `Authorization: Bearer <token>`, times out after 10 seconds (the audio upload has its own 30-second timeout), and a 401 throws `UnauthorizedError` so the app signs out cleanly.
  - Multipart uploads on Expo SDK 58 must go through the `File.bytes()` wrapper from `expo-file-system` (see `parseMaintenanceAudio`); the legacy `{ uri, name, type }` form descriptor throws `Unsupported FormDataPart implementation`.
  - Bottom tabs (`frontend/app/(tabs)/`): `index` (Home), `history`, and `account` (`account.tsx`: email, plan, language, sign out). The root `_layout.tsx` auth guard redirects between `/login` and `/(tabs)`.

## Authentication & Multi-vehicle Architecture
- **Auth provider:** Supabase Auth (email + password, and Google). Google uses the native SDK plus `supabase.auth.signInWithIdToken` (`frontend/service/googleAuth.ts`), never a browser OAuth redirect. It requires `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (the **Web** OAuth client ID) in `frontend/.env`; iOS also needs `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`. The frontend uses `@supabase/supabase-js` with `AsyncStorage` session persistence in `frontend/service/supabase.ts`; session state (`user`, `isLoggedIn`, `authLoading`, `signIn`, `signUp`, `logout`) lives in `frontend/context/AppContext.tsx`.
- **Backend validation:** Express validates tokens with the `requireAuth` middleware (`backend/src/middleware/requireAuth.ts`, created via `createRequireAuth(prisma)`), which upserts the `User` and sets `req.user`. It needs `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `backend/.env`.
- **Ownership:** A user owns many vehicles. Every vehicle route resolves the vehicle with `getOwnedVehicle(vehicleId, userId)` and answers `404` (never `403`) when it is missing or not owned.
- **Routes:**
  - Public: `GET /api/status`.
  - Protected: `POST /api/parse-maintenance`, `POST /api/parse-maintenance/audio` (`requireAuth` runs before Multer), `GET|POST /api/vehicles`, `PATCH|DELETE /api/vehicles/:vehicleId`.
  - Vehicle-scoped: `GET|POST /api/vehicles/:vehicleId/maintenance`, `PUT /api/vehicles/:vehicleId/intervals`, `PATCH /api/vehicles/:vehicleId/mileage`, `PATCH /api/vehicles/:vehicleId/unit`.
  - The old unscoped routes (`/api/maintenance`, `/api/intervals`, `/api/vehicle/*`) no longer exist.
- **Frontend state:** `useApp()` exposes `vehicles`, `selectedVehicle`, `vehiclesLoaded`, `vehiclesError`, and `addVehicle` / `editVehicle` / `removeVehicle`. Home and History must handle three empty cases: loading, connection error (retry card), and no vehicles (add-first-vehicle card).

## Coding & Localization Standards
- **Language:** ALL code, identifiers, types, API error messages, and **code comments MUST be strictly in English**.
- **UI Localization (i18n):** Every user-facing string in `frontend/` must support both Spanish (`es`) and English (`en`) via `useApp()` (`lang` and `t`).
- **Canonical Maintenance Keys:**
  - Database records (`MaintenanceRecord.action`, `MaintenanceRecord.part`, `ServiceInterval.part`) store canonical lowercase English keys (e.g., `"change"`, `"engine oil"`, `"brake pads"`), normalized via `normalizePart()` in `backend/src/services/intervalEngine.ts`.
  - UI components must display localized labels using `formatPart()` and `formatAction()` from `frontend/utils/formatMaintenance.ts`, while preserving canonical keys when saving unless the user manually edits them.
- **Shared Modal Pattern:** Reuse `frontend/components/AppModal.tsx` (`variant`: `'center' | 'sheet' | 'bare'`) for modals instead of duplicating backdrop, keyboard avoidance, and header markup. Android already resizes the window above the keyboard, so do not add manual keyboard-height padding there; `KeyboardAvoidingView` is used on iOS only (same rule for `app/login.tsx`).

## Core Domain Rules (Do Not Violate)
- **Distance Units (`mi` / `km`):**
  - Stored per vehicle in `Vehicle.distanceUnit` (`'mi' | 'km'`).
  - Unit switching is handled atomically on the backend (`PATCH /api/vehicles/:vehicleId/unit` inside `prisma.$transaction`), converting odometer, existing records, and rounding converted intervals to the nearest `500`.
  - **NEVER** hardcode `"km"` or `"mi"` in frontend components. Always read `distanceUnit` from `useApp()`.
- **Maintenance Alert & Sorting Logic (`backend/src/services/intervalEngine.ts`):**
  - Evaluate distance and time **independently** ("whichever comes first"):
    - `overdue`: `milesRemaining <= 0` OR `daysRemaining <= 0`.
    - `due_soon`: `milesRemaining <= max(500 mi / 800 km, 15% of interval)` OR `daysRemaining <= 30`.
    - `ok`: neither threshold reached.
    - `untracked`: no prior `MaintenanceRecord` for that part.
  - **NEVER** introduce artificial daily mileage assumptions (e.g., no fixed `30 mi/day` projection).
  - Alert sorting order:
    1. Status bucket: `overdue` -> `due_soon` -> `ok` -> `untracked`.
    2. Within `overdue` and `due_soon`: sort by `progress` (%) descending (tie-break: `daysRemaining` ascending).
    3. Within `ok`: sort strictly by `daysRemaining` ascending (tie-break: `milesRemaining` ascending).
    4. Within `untracked`: sort by `monthsInterval` ascending, then `mileageInterval` ascending.

## Working Style for Agent Edits
- Keep changes scoped strictly to the files and requirements requested in the prompt.
- Do not refactor unrelated screens, remove existing endpoints, or alter `schema.prisma` datasource settings.
- After editing TypeScript files, verify there are no type errors: `npx tsc --noEmit --ignoreDeprecations 6.0` in `frontend/` and `npx tsc --noEmit --module node16` in `backend/` (both `tsconfig.json` files trigger TypeScript deprecation errors on a plain `tsc` run).