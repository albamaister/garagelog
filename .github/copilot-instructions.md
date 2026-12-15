# GarageLog — Copilot Project Instructions

GarageLog is a cross-platform mobile vehicle maintenance app focused on extreme simplicity, voice/AI logging, proactive preventive reminders, and Freemium monetization (subscription + contextual affiliate links + PDF export).

## Repository Structure
- `backend/`: Node.js + Express + TypeScript + Prisma + Supabase PostgreSQL + Google Gemini API.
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
  - Use `useSafeAreaInsets` from `react-native-safe-area-context` for screen top/bottom spacing instead of React Native's `SafeAreaView`.
  - API base URL comes from `process.env.EXPO_PUBLIC_API_URL` in `frontend/.env`.

## Coding & Localization Standards
- **Language:** ALL code, identifiers, types, API error messages, and **code comments MUST be strictly in English**.
- **UI Localization (i18n):** Every user-facing string in `frontend/` must support both Spanish (`es`) and English (`en`) via `useApp()` (`lang` and `t`).
- **Canonical Maintenance Keys:**
  - Database records (`MaintenanceRecord.action`, `MaintenanceRecord.part`, `ServiceInterval.part`) store canonical lowercase English keys (e.g., `"change"`, `"engine oil"`, `"brake pads"`), normalized via `normalizePart()` in `backend/src/services/intervalEngine.ts`.
  - UI components must display localized labels using `formatPart()` and `formatAction()` from `frontend/utils/formatMaintenance.ts`, while preserving canonical keys when saving unless the user manually edits them.
- **Shared Modal Pattern:** Reuse `frontend/components/AppModal.tsx` (`variant`: `'center' | 'sheet' | 'bare'`) for modals instead of duplicating backdrop, keyboard avoidance, and header markup.

## Core Domain Rules (Do Not Violate)
- **Distance Units (`mi` / `km`):**
  - Stored per vehicle in `Vehicle.distanceUnit` (`'mi' | 'km'`).
  - Unit switching is handled atomically on the backend (`PATCH /api/vehicle/unit` inside `prisma.$transaction`), converting odometer, existing records, and rounding converted intervals to the nearest `500`.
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
- After editing TypeScript files, verify there are no type errors (`npx tsc --noEmit` in `backend/` and `frontend/`).