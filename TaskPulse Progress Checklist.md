# TaskPulse: Phase by Phase Progress Checklist

Companion to **TaskPulse Project Proposal v2** (full rules are in the PDF sections named below).
Stack: Next.js, TypeScript, Tailwind, shadcn/ui, Prisma, Neon, Better Auth, Recharts, cron-job.org, Vercel.

## How to use
- When a task is done **and tested**, change `[ ]` to `[x]`.
- Tick a box in **Overall Progress** only when every box in that phase is ticked.
- Tell Antigravity: *"After each task, test it and tick its box in this file. Never tick untested work."*

## Overall Progress
- [x] Phase 0: Preparation
- [x] Phase 1: Project Setup and Database
- [x] Phase 2: Login and Members
- [x] Phase 3: Tasks and Submissions
- [x] Phase 4: Penalties, Settings, Audit and Cron Endpoint
- [x] Phase 5: Dashboards, Charts and CSV Export
- [x] Phase 6: Deployment and Cron Job
- [ ] Final Testing

---

## Phase 0: Preparation
- [x] Install Node.js (LTS)
- [x] Install Git
- [x] Install Antigravity
- [x] Create GitHub account
- [x] Create Neon account and project
- [x] Create Vercel account
- [x] Confirm optional choices (PDF section 5.2)
- [x] Copy the Neon connection strings

**Check**
- [x] `node -v` and `git --version` show versions

## Phase 1: Project Setup and Database (PDF section 07)
**Setup**
- [x] Create Next.js project with TypeScript and Tailwind
- [x] Add shadcn/ui and Prisma
- [x] Add `.env` and keep it out of Git
- [x] Connect Neon

**Database tables**
- [x] user, session, account, verification (Better Auth)
- [x] Task
- [x] TaskAssignment (unique taskId + userId)
- [x] Penalty (unique autoKey)
- [x] PenaltyRule
- [x] SystemSettings with one default row
- [x] AuditLog

**Check**
- [x] Migration runs without errors
- [x] App opens at http://localhost:3000
- [x] All tables are visible in Neon
- [x] Code committed to GitHub

## Phase 2: Login and Members (PDF sections 02, 4.1, 4.2)
**Feature: Login and security**
- [x] Email and password login
- [x] Public sign-up disabled
- [x] Repeated login attempts limited
- [x] First admin created with seed script
- [x] Admin and member redirected to their own dashboard
- [x] Role checked on the server for every action
- [x] User can change own password

**Feature: Member management**
- [x] Add member with temporary password
- [x] Edit member and change role
- [x] Deactivate member and end their sessions
- [x] Admin password reset
- [x] Last active admin cannot be deactivated or demoted

**Check**
- [x] New member can log in
- [x] Member cannot open `/admin` pages
- [x] Deactivated user cannot log in
- [x] Code committed to GitHub

## Phase 3: Tasks and Submissions (PDF sections 03, 4.3, 4.4)
**Feature: Task management**
- [x] Create task (title, description, category, due date)
- [x] Custom grace time and custom penalties per task
- [x] Assign to one, several or all active members
- [x] Edit task
- [x] Reassign a pending assignment
- [x] Extend deadline for everyone or one member
- [x] Soft delete task

**Feature: Submission**
- [x] Member task list with deadline and time left
- [x] Add note and/or http/https link
- [x] Mark Complete using server time only
- [x] Only one submission allowed

**Feature: Status rules**
- [x] One function calculates all statuses
- [x] PENDING, ON_TIME, LATE, MISSED work
- [x] Overdue label shows
- [x] Submission blocked after missed cutoff
- [x] Times shown in Asia/Karachi

**Check**
- [x] Before cutoff gives ON_TIME, after it gives LATE
- [x] Tests pass for exact cutoff moments
- [x] Member cannot see another member's task
- [x] Code committed to GitHub

## Phase 4: Penalties, Settings, Audit and Cron Endpoint (PDF sections 4.5 to 4.8, 4.11, 9.1)
**Feature: System settings**
- [x] Default late and missed penalty
- [x] Grace minutes and late window hours
- [x] Unit label (Points or PKR)
- [x] Auto penalty on/off switch
- [x] Tier rules without overlap
- [x] Negative values rejected

**Feature: Penalty engine**
- [x] Late penalty (task custom, then tier, then default)
- [x] Missed penalty (task custom, then default)
- [x] No duplicate automatic penalty
- [x] Old penalties unchanged when rules change

**Feature: Penalty ledger**
- [x] Admin sees all, member sees own
- [x] Filters and totals
- [x] Mark Paid
- [x] Waive with reason

**Feature: Overrides and adjustments**
- [x] Change status with reason
- [x] Penalty updates after override
- [x] Extending a MISSED task returns it to PENDING
- [x] Paid penalties never change automatically
- [x] Manual adjustment (positive or negative)

**Feature: Audit log**
- [x] All admin changes recorded, including Phase 2 and 3 actions
- [x] View and filter page
- [x] No passwords or secrets in the log

**Feature: Cron endpoint**
- [x] `GET /api/cron/check-tasks` created
- [x] Returns 401 without the correct `CRON_SECRET`
- [x] Marks overdue assignments MISSED and creates penalties
- [x] Works in limited batches within 30 seconds

**Check**
- [x] Calling the endpoint twice creates no duplicate
- [x] Code committed to GitHub

## Phase 5: Dashboards, Charts and CSV Export (PDF sections 4.9, 4.10)
**Feature: Dashboards**
- [x] Member dashboard (pending, overdue, unpaid total, performance)
- [x] Admin dashboard (status counts, overdue, unpaid total, recent activity)
- [x] Empty states and mobile layout

**Feature: Charts and reports**
- [x] Donut chart (status breakdown)
- [x] Bar chart (member comparison)
- [x] Punctuality trend line
- [x] Penalty trend bar
- [x] Filters: date range, member, category

**Feature: CSV export**
- [x] Export assignments
- [x] Export penalties
- [x] Spreadsheet formula injection blocked

**Check**
- [x] Chart numbers match a manual count
- [x] CSV opens correctly
- [x] Code committed to GitHub

## Phase 6: Deployment and Cron Job (PDF section 9.2)
**Deployment**
- [x] Push code to GitHub (without `.env`)
- [x] Import project in Vercel
- [x] Add DATABASE_URL and DIRECT_URL
- [x] Add BETTER_AUTH_SECRET and BETTER_AUTH_URL
- [x] Add CRON_SECRET
- [x] Run production migration
- [x] Create production admin

**Cron job (cron-job.org)**
- [x] Create free account
- [x] Add the endpoint URL
- [x] Set schedule to every 1 hour
- [x] Add header `Authorization: Bearer YOUR_SECRET`
- [x] Turn on failure notifications

**Check**
- [x] Live site works with HTTPS
- [x] cron-job.org history shows status 200

---

## Final Testing
Settings: deadline 5:00 PM, grace 15 min, window 24 h, late 100, missed 300, no tiers.

- [ ] Submit 5:10 PM: ON_TIME, no penalty
- [ ] Submit 5:20 PM: LATE, penalty 100
- [ ] No submission after 5:15 PM next day: MISSED, penalty 300, submit blocked
- [ ] Cron run twice: only one penalty
- [ ] Extend a MISSED task into the future: PENDING, unpaid penalty waived
- [ ] Waive a penalty: reason saved and logged
- [ ] Change default penalty: old penalties unchanged
- [ ] Auto penalty off: MISSED with no penalty
- [ ] Member opening admin page: access denied
- [x] Cron URL without secret: 401
