# Tutor UG API (Spring Boot)

## Running locally

```bash
cd backend
mvn spring-boot:run        # uses the `dev` profile automatically
```

The `dev` profile (`application-dev.yml`) gives you:

- a file-based H2 database (`backend/.data/`, seeded with demo data) in PostgreSQL mode, built by the same Flyway migrations as production
- the published development JWT secret
- simulated mobile money: top-ups and withdrawals change balances without a provider
- a stand-in for the AI that writes and marks tutor assessments

To get an admin account, set
`ADMIN_BOOTSTRAP_EMAIL` and `ADMIN_BOOTSTRAP_PASSWORD` (see below).

To run against PostgreSQL, the way production does:

```bash
JWT_SECRET=$(openssl rand -base64 48) docker compose up --build   # from the repo root
```

## Configuration

Every way of starting the API other than `mvn spring-boot:run` (a packaged jar,
Docker, a hosting platform) uses the **safe defaults** in `application.yml`. The
API refuses to start until these are set:

| Variable | Purpose |
| --- | --- |
| `JDBC_DATABASE_URL` | PostgreSQL JDBC URL (required) |
| `JDBC_DATABASE_USERNAME` / `JDBC_DATABASE_PASSWORD` | Database credentials (password required) |
| `JWT_SECRET` | Random secret, at least 32 bytes. The dev default is refused outside `dev`/`test`. |

Optional:

| Variable | Default | Purpose |
| --- | --- | --- |
| `ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD` | empty | Creates the first admin at startup if that email has no account. The password needs at least 12 characters. Public registration can only create students and tutors. |
| `ALLOW_SIMULATED_TOP_UP` | `false` | Simulated mobile money. Never enable it where real users can reach the API. |
| `ANTHROPIC_API_KEY` | empty | Claude API key that writes and marks tutor assessments. Without it, tutors see “busy, try again”. |
| `AI_PROVIDER` | `claude` (`stand-in` in `dev`) | `stand-in` uses sample questions and marks by answer length. Never use it where real tutors sign up. |
| `AI_MODEL` | `claude-opus-5-5` | Claude model used for assessments. |
| `APP_PUBLIC_URL` | `http://localhost:5173` | Web app URL used in email links |
| `CORS_ALLOWED_ORIGINS` | localhost + GitHub Pages | Comma-separated list of origins |
| `PLATFORM_FEE_PERCENT` | `10` | Fee taken from each completed session. It is locked in per booking. |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD` | empty | SMTP settings. Email is skipped while `MAIL_HOST` is empty. |

`GET /actuator/health` is public and suitable for load-balancer health checks.

## Database migrations

Flyway owns the schema (`src/main/resources/db/migration`), and Hibernate only
validates it. To change an entity, add a new `V<n>__what_changed.sql` file;
never edit a migration that has already run.

Databases created by the old `ddl-auto: update` setting have no Flyway history,
and they are missing columns added since (for example `sessions.version` and the
dispute fields). For a development database, drop it and let Flyway recreate it.
A database holding real data needs a hand-written migration instead.

## Money model

- Amounts are whole UGX in `long` columns.
- When a student books, the fee moves from their available balance into escrow.
- When a session completes, the tutor receives the net amount and the platform
  fee is credited to the **platform ledger account** (user id `platform`). It is
  a system account that cannot sign in. Penalty shares and recovered tutor
  debts are credited there too.
- Admins pay platform revenue out with `POST /api/admin/withdraw`.
- For every wallet, the sum of its `wallet_transactions` equals its available
  balance. `SecurityAndLedgerIntegrationTest` checks this.

## Tutor assessments

Tutors are hidden and cannot be booked until an admin verifies them, and an
admin can only verify a tutor who has passed an assessment:

Students come to Tutor UG for someone who can teach a unit the way their own
lecturer does, so the quiz is written from the lecture notes the tutor will teach
from. Tutors are students too (a first-year can teach a fourth-year who is
retaking a unit), so grades and year of study are never asked for.

1. The tutor names a course unit and uploads their notes (1 to 5 PDF, JPG, PNG or
   text files, 5 MB each, 15 MB in total; kept in the database, downloadable by
   admins only).
2. Claude writes 7 multiple-choice and 3 written questions from those notes only,
   using the lecturer's methods and wording, and records where each came from.
   The 20-minute clock runs on the server, and answers are autosaved.
3. Multiple choice (49 points) is marked by the server, writing (51) by Claude
   against the notes. 70% passes. After a fail, the next attempt opens 24 hours
   later for that unit; other units can be tried straight away (5 quizzes a day).
4. An admin checks the notes, answers and warning signs, then verifies. That
   publishes the score, which stays separate from student ratings.

Each unit is verified on its own. A tutor can be verified in as many units as they
like, but students only see and book the ones they have passed and an admin has
approved. Once a tutor is verified, the admin approves or rejects each new unit.

To try the real marker locally, run `ant auth login` (or set
`ANTHROPIC_API_KEY`) and start the API with `AI_PROVIDER=claude`.

**Upgrading:** tutors who were never verified disappear from search until they
pass. The same goes for verified tutors with no
approved unit.

## Disputes

After a session's start time, either participant can call
`POST /api/sessions/{id}/dispute` with `{ "reason": "..." }`. The fee stays in
escrow and automatic settlement skips the session. An admin then resolves it
with `POST /api/admin/sessions/{id}/resolve-dispute` and
`{ "outcome": "PAY_TUTOR" | "REFUND_STUDENT", "note": "..." }`.

## Tests

```bash
mvn verify
```

The tests use the `dev` profile and the fixtures in `TestDataSeeder`. CI runs
them on every push and pull request (`.github/workflows/ci.yml`).
