# TaskPulse — Session Handover

## 1. Required Reading for New Session
Before writing any code in a new chat, read these files completely:
1. `TaskPulse Project Proposal v2.pdf` (Note: ignore `TaskPulse_Project_Proposal.pdf`, which is an older v1 file in the folder)
2. `TaskPulse Progress Checklist.md`
3. `AGENTS.md` (Next.js 16.5.1 uses `proxy.ts`, `cacheComponents: true`, and updated Next.js APIs — read `node_modules/next/dist/docs/` before writing Next.js-specific code)

## 2. Working Rules & User Preferences
- **Language:** Talk to the user in simple **Roman Urdu**. Keep all code, comments, filenames, and docs in **English**.
- **Stack Choice (PDF Section 5.2):** **Option A** (Neon PostgreSQL, Prisma, Better Auth, shadcn/ui, Recharts, Penalty unit: Points).
- **Free Tools Only:** Use only free open-source libraries and free plans. Cron is **cron-job.org only** (never Vercel Cron / `vercel.json` crons).
- **Workflow:**
  - Follow `TaskPulse Progress Checklist.md` in order, starting at the first unticked feature/task.
  - Build **ONE feature at a time**.
  - After each feature: test it yourself, then **STOP** and report:
    1) What you built
    2) What you tested and the result
    3) Exact steps for the user to check it
    4) Anything not working
  - Ask `"Is this OK?"` and wait. Tick checklist boxes **only after** the user says OK.
  - Never start the next phase without the user's explicit permission.
  - Never put secrets/passwords in code, chat, or Git. Guide the user step by step for passwords/accounts/keys.

## 3. Current Project Status (Verified)
- **Phase 0 & Phase 1 (Local Setup + Database):** Completed and verified locally on PostgreSQL (`postgresql-x64-18` on `localhost:5432`, database `taskpulse`). Neon account/strings & GitHub remote push are deferred to Phase 6.
- **Phase 2 (Login and Members):** Completed and verified (`src/lib/auth.ts`, `src/lib/auth-helpers.ts`, `src/proxy.ts`, `prisma/seed.ts`, `/login`, `/profile`, `/admin/members`).
- **Phase 3 (Tasks and Submissions):** Completed and verified (`src/lib/task-status.ts`, `src/lib/time.ts`, `/admin/tasks`, `/tasks`).
- **Phase 4 (Penalties, Settings, Audit and Cron Endpoint):** Completed and verified (`src/lib/penalty-engine.ts`, `src/lib/penalty-rules.ts`, `src/lib/cron-auth.ts`, `/admin/settings`, `/admin/penalties`, `/penalties`, `/admin/audit`, `GET /api/cron/check-tasks`).
- **Phase 5 (Dashboards, Charts and CSV Export):** Completed and verified:
  - `src/lib/analytics.ts`, `src/lib/member-assignments.ts`, `/dashboard`, `/admin`.
  - `src/lib/reports.ts`, `src/components/reports-dashboard.tsx`, `/admin/reports` (4 Recharts graphs + due-date/member/category filters + weekly/monthly toggle).
  - `src/lib/csv.ts`, `GET /api/admin/export/assignments`, `GET /api/admin/export/penalties` (formula-injection safe, numbers stay numbers).
- **Pre-deployment checks:**
  - `npm test`: **32/32** unit tests passing (`tests/*.test.ts`).
  - `package.json` includes `"postinstall": "prisma generate"` for Vercel builds.
  - `.gitignore` excludes `.env*` while keeping `.env.example`.

## 4. Exact Next Step (Phase 6: Deployment and Cron Job + Final Testing)
Only Phase 6 (external accounts/deployment) and live Final Testing remain:
1. **Neon PostgreSQL:** Create free Neon account & project, copy pooled `DATABASE_URL` and direct `DIRECT_URL`.
2. **GitHub:** Configure local `git user.name` & `user.email`, commit code (verify `.env` is NOT included), create GitHub repo and push.
3. **Vercel:** Import repo, add env vars (`DATABASE_URL`, `DIRECT_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `CRON_SECRET`), run production migration (`npx prisma migrate deploy`) and seed initial admin (`npm run db:seed`).
4. **cron-job.org:** Create free cron job hitting `https://YOUR-APP.vercel.app/api/cron/check-tasks` every 1 hour with `Authorization: Bearer YOUR_SECRET` and failure notifications enabled.
5. **Final Testing:** Verify all 10 checklist items on the live site and tick remaining boxes in `TaskPulse Progress Checklist.md`.
