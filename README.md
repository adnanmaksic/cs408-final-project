# Assignment & Grade Tracker

[![CI](https://github.com/adnanmaksic/cs408-final-project/actions/workflows/ci.yml/badge.svg)](https://github.com/adnanmaksic/cs408-final-project/actions/workflows/ci.yml)

A full-stack web app that helps college students plan their assignments and track their grades: what's due this week, a live weighted grade for every course, and a "what do I need?" calculator.

Built with Node.js, Express, SQLite (better-sqlite3), Pug and Bootstrap 5, and deployed on AWS EC2 behind nginx. Accounts use bcrypt-hashed passwords and server-side sessions stored in SQLite.

**Live:** <http://35.88.89.230/>

## Features

- **Dashboard:** everything due in the next 7 days across all courses, overdue work flagged in red, and a grade card for each course this term.
- **Courses:** add each syllabus's grading categories and weights (they must total 100%), a target grade, and your instructor's letter-grade cutoffs.
- **Assignments:** add, edit, mark submitted and delete assignments; enter scores as they come back.
- **Live grades:** a weighted current grade and letter grade for every course, based only on the categories that have scores so far.
- **Grade Calculator:** set a target and see the average you need on the remaining work, with what-if scores that update as you type (nothing is saved).
- **Assignment Search:** filter by course, category, status, due-date range and keyword.
- **Private by design:** every page and query is limited to the logged-in user, so another user's course or assignment is a 404.

## Screenshots

| Dashboard | Course detail |
| --- | --- |
| ![Dashboard with assignments due this week and grade cards](docs/screenshots/dashboard.jpg) | ![Course detail with current grade, needed average and assignments by category](docs/screenshots/course-detail.jpg) |
| **Grade Calculator** | **Search results** |
| ![Grade Calculator with target grade and what-if scores](docs/screenshots/calculator.jpg) | ![Assignment search results filtered by status](docs/screenshots/search-results.jpg) |
| **My Courses** | |
| ![Course list with current grades](docs/screenshots/courses.jpg) | |

On a phone (375 px wide):

<p>
  <img src="docs/screenshots/mobile-dashboard.jpg" alt="Dashboard on a phone" width="240">
  <img src="docs/screenshots/mobile-course.jpg" alt="Course detail on a phone" width="240">
  <img src="docs/screenshots/mobile-404.jpg" alt="404 page on a phone" width="240">
</p>

## 1. Install first

- [Node.js](https://nodejs.org/) **20 or newer** (22 LTS recommended; includes npm)
- Git and a bash shell (Linux/macOS terminal, or Git Bash on Windows)

## 2. Run locally

```bash
git clone https://github.com/adnanmaksic/cs408-final-project.git
cd cs408-final-project
./start.sh
```

Then open <http://localhost:3000/>. Use `PORT=8080 ./start.sh` for a different port.

`start.sh` creates the SQLite database at `data/grade-tracker.db` and a demo account you can log in with:

| Email | Password |
| --- | --- |
| `demo@gradetracker.test` | `demo-password` |

Database commands: `npm run db:migrate` applies any new files in `db/migrations/`, and `npm run db:seed` adds the demo account (both are safe to run again). To start over, stop the app and delete the `data/` folder.

## Tests and coverage

```bash
npm test                # all Jest + Supertest tests (in-memory database)
npm run test:coverage   # same, plus a coverage report in coverage/
```

`npm run test:coverage` fails if line, statement, function or branch coverage drops below **70%**. It covers `app.js`, `lib/`, `routes/` and `db/`. GitHub Actions runs it on Node 20 and 22 for every push and pull request, then checks that `./start.sh` serves the app from a fresh clone (see `.github/workflows/ci.yml`). At `cp7` coverage is about 97% of lines and 90% of branches.

## Accessibility, phones and errors

- **Responsive:** Bootstrap's grid and breakpoints, so every page fits a 375 px phone with no sideways scrolling. Wide tables scroll inside their card, and less important columns hide on small screens.
- **Accessibility:** every page has `lang`, a unique title, one `<h1>`, headings in order, a "Skip to content" link and a `<main>` landmark. Every form field has a label, and errors are tied to their field with `aria-describedby`. Icon-only buttons have `aria-label`s, and course badges choose dark or white text so a user-chosen color stays readable (WCAG contrast). `tests/polish.test.js` checks all of this on every page.
- **Error pages:** unknown pages, and other users' records, get a friendly 404 with links back into the app. Bad requests keep their 4xx status. Server errors get a 500 page that never shows details; those go to the server log (`journalctl -u grade-tracker`).

## 3. Deploy to EC2 (Ubuntu 24.04)

1. Launch an Ubuntu 24.04 LTS instance (t2.micro or t3.micro). In its security group allow SSH (22) from your IP and HTTP (80) from anywhere.
2. Connect: `ssh -i ~/keys/mykey.pem ubuntu@<PUBLIC-IP>`
3. Install packages and clone the app into `/opt/grade-tracker`:

   ```bash
   curl -O https://raw.githubusercontent.com/adnanmaksic/cs408-final-project/main/scripts/setup.sh
   bash setup.sh
   ```

4. Create `.env`, set up the database, and register the app with systemd and nginx:

   ```bash
   bash /opt/grade-tracker/scripts/configure.sh
   ```

5. Open `http://<PUBLIC-IP>/`. Check that it survives a reboot: `sudo reboot`, wait a minute, reload the page.
   Troubleshooting: `systemctl status grade-tracker` and `journalctl -u grade-tracker`.

### Updating the server

On the server:

```bash
cd /opt/grade-tracker && git pull && npm ci --omit=dev && npm run db:migrate && sudo systemctl restart grade-tracker
```

Or from your laptop (runs the tests, copies the code, restarts and checks `/api/health`):

```bash
./deploy/deploy.sh -h <PUBLIC-IP> -i ~/keys/mykey.pem
```

`deploy/setup-ec2.sh` is an alternative to steps 3–4: run `sudo bash deploy/setup-ec2.sh` from a clone of the repo, or from just the `deploy/` folder copied up with `scp` (then use `deploy.sh` to send the code).

## Project layout

| Path | Purpose |
| --- | --- |
| `app.js`, `server.js` | Express app and the entry point that starts it |
| `routes/pages.js` | Landing, About, and the Dashboard (due in the next 7 days, overdue work, grade cards) |
| `routes/courses.js`, `lib/courses.js` | Course List, Course Detail, Add/Edit Course with grading categories (weights must total 100%) and letter-grade cutoffs, Delete, Grade Calculator |
| `lib/grades.js` | Grade math: weighted current grade, letter grade, and the average needed on remaining work. Also runs in the browser for the calculator's live what-if scores |
| `routes/assignments.js`, `lib/assignments.js` | Add/Edit Assignment, mark submitted, Delete, and Assignment Search (course, category, status, due-date range and keyword filters, with a separate results view) |
| `lib/dates.js` | Due dates, stored as wall-clock times like `2026-11-20T23:59` |
| `routes/auth.js` | Register, Log In and Log Out (bcrypt, express-validator, sessions) |
| `lib/auth.js` | Loads the logged-in user, `requireLogin` for protected routes, flash messages |
| `lib/db.js`, `lib/session-store.js` | SQLite connection and the SQLite-backed session store |
| `db/migrations/`, `db/migrate.js` | Schema (users, courses, categories, assignments, sessions) and the migration runner |
| `db/seed.js` | Demo account with sample courses, categories and assignments |
| `views/layout.pug` | Shared layout used by every page: Bootstrap navbar (header) and footer |
| `views/*.pug` | Page templates |
| `public/` | CSS, favicon and small page scripts |
| `lib/colors.js` | Picks readable badge text (dark or white) for each course color |
| `views/error.pug` | Shared 404 / 4xx / 500 error page |
| `tests/` | Jest + Supertest tests, including the accessibility checks in `polish.test.js` |
| `docs/screenshots/` | Screenshots used in this README |
| `.github/workflows/ci.yml` | CI: tests on Node 20 and 22, plus a `./start.sh` smoke test |
| `start.sh` | Checks tools, installs dependencies, starts the app |
| `scripts/setup.sh` | Installs packages on a fresh EC2 instance and clones the app |
| `scripts/configure.sh` | Creates `.env`, database, systemd service and nginx config |
| `deploy/setup-ec2.sh` | One-step server setup (alternative to the two scripts above) |
| `deploy/grade-tracker.service` | systemd unit: starts the app on boot, restarts it if it crashes |
| `deploy/nginx-grade-tracker.conf` | nginx site: forwards port 80 to the app on port 3000 |
| `deploy/deploy.sh` | Deploys from your laptop and checks `/api/health` |
