# TaskPulse

Task Accountability & Penalty Management System built with Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, Prisma, PostgreSQL (Neon), Better Auth, and Recharts.

## Features

- **Authentication & Role Access (`Better Auth`):** Email/password sign-in, rate-limited auth endpoints, public sign-up disabled, deactivated user session blocking, and server-side role checks (`ADMIN` / `MEMBER`).
- **Member Management (`/admin/members`):** Add members with temporary passwords, edit roles/profiles, deactivate/reactivate (with immediate session termination), reset passwords, and protect the last active admin.
- **Tasks & Submissions (`/admin/tasks`, `/tasks`):** Task creation, custom grace/penalties, assign to selected or all active members, deadline extensions, reassignments, soft deletes, single-submission proof (`note` and/or `http`/`https` link), and unified server-time status rules (`Asia/Karachi`).
- **Penalty Engine & Ledger (`/admin/penalties`, `/penalties`):** Automatic late (custom → tier → default) and missed (custom → default) penalties with duplicate prevention (`autoKey`), paid/waived settlement, manual adjustments, and status overrides.
- **System Settings & Audit Log (`/admin/settings`, `/admin/audit`):** Configurable grace minutes, late window, default penalties, non-overlapping late tiers, unit label (`Points` / `PKR`), auto-penalty toggle, and read-only audit trail.
- **Hourly Cron Endpoint (`GET /api/cron/check-tasks`):** Protected by `Authorization: Bearer <CRON_SECRET>`, processes overdue `PENDING` assignments in bounded batches for `cron-job.org`.
- **Dashboards, Analytics & CSV Export (`/dashboard`, `/admin`, `/admin/reports`):** Live KPIs, empty states, 4 Recharts charts with filters, and formula-injection-safe CSV exports (`GET /api/admin/export/assignments`, `GET /api/admin/export/penalties`).

## Local Setup

1. Install dependencies:
   ```bash
   npm install --no-audit --no-fund --legacy-peer-deps
   ```
2. Copy `.env.example` to `.env` and fill in your local PostgreSQL / Neon URLs, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `CRON_SECRET`, and `SEED_ADMIN_*` values.
3. Run database migrations and seed the default settings + initial admin:
   ```bash
   npx prisma migrate deploy
   npm run db:seed
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — Start Next.js development server
- `npm run build` — Build for production (`postinstall` runs `prisma generate`)
- `npm run lint` — Run ESLint
- `npm test` — Run unit tests (`tsx --test tests/*.test.ts`)
- `npm run db:seed` — Seed default `SystemSettings` and initial `ADMIN` user

## Production Deployment (Vercel + Neon + cron-job.org)

1. Push the repository to GitHub (`.env` is ignored by `.gitignore`).
2. Import the project into Vercel and set `DATABASE_URL`, `DIRECT_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, and `CRON_SECRET`.
3. Run `npx prisma migrate deploy` and `npm run db:seed` against your production Neon database.
4. Configure an hourly `GET` job on `cron-job.org` pointing to `https://YOUR-APP.vercel.app/api/cron/check-tasks` with header `Authorization: Bearer YOUR_CRON_SECRET`.
