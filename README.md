# Grade Tracker

- Name: Adnan Maksic
- Class: CS408

Live: http://35.88.89.230/

## Overview

Grade Tracker is a web app for keeping track of assignments and grades. You
add your courses with the grading categories and weights from the syllabus,
then add assignments and scores as they come in. It shows what's due this
week, a weighted grade for every course, and the average you need on the rest
of the work to hit your target grade.

Pages: landing page, about, log in / register, dashboard, course list, course
detail, add/edit course, add/edit assignment, grade calculator, assignment
search and search results.

Built with Node.js, Express, SQLite (better-sqlite3), Pug and Bootstrap 5.
It runs on an AWS EC2 instance behind nginx.

## Screenshots

![Dashboard](docs/screenshots/dashboard.jpg)
![Course detail](docs/screenshots/course-detail.jpg)
![Grade calculator](docs/screenshots/calculator.jpg)
![Search results](docs/screenshots/search-results.jpg)
![Courses](docs/screenshots/courses.jpg)

On a phone:

<img src="docs/screenshots/mobile-dashboard.jpg" alt="Dashboard on a phone" width="240">
<img src="docs/screenshots/mobile-course.jpg" alt="Course detail on a phone" width="240">
<img src="docs/screenshots/mobile-404.jpg" alt="404 page on a phone" width="240">

## Running it locally

You need Node.js 20 or newer and Git Bash (or a Linux/Mac terminal).

    git clone https://github.com/adnanmaksic/cs408-final-project.git
    cd cs408-final-project
    ./start.sh

Open http://localhost:3000/ and log in with the demo account:

    email: demo@gradetracker.test
    password: demo-password

start.sh installs the packages, makes the database in "data/grade-tracker.db"
and adds the demo account. Use "PORT=8080 ./start.sh" for a different port.
To start over, stop the app and delete the "data" folder.

## Tests

    npm test

Runs all the Jest and Supertest tests on an empty in-memory database.
"npm run test:coverage" does the same thing and prints the coverage, and it
fails if coverage goes under 70%. GitHub Actions runs it on every push along
with a check that start.sh works from a fresh clone.

## Deploying to EC2

1. Launch an Ubuntu 24.04 instance (t2.micro or t3.micro). The security group
   needs SSH (22) from your IP and HTTP (80) from anywhere.
2. SSH in and run the two setup scripts:

        ssh -i ~/keys/mykey.pem ubuntu@<PUBLIC-IP>
        curl -O https://raw.githubusercontent.com/adnanmaksic/cs408-final-project/main/scripts/setup.sh
        bash setup.sh
        bash /opt/grade-tracker/scripts/configure.sh

   setup.sh installs Node, nginx and git and clones the app into
   /opt/grade-tracker. configure.sh makes the .env file with a session secret,
   sets up the database, and registers the systemd service and the nginx site.
3. Open http://<PUBLIC-IP>/. It starts back up on its own after a reboot.

To update the server after pushing:

    cd /opt/grade-tracker && git pull && npm ci --omit=dev && npm run db:migrate && sudo systemctl restart grade-tracker

If something's wrong, "systemctl status grade-tracker" and
"journalctl -u grade-tracker" show what happened.

## Design

1. Routes: routes/ has one file each for auth, courses, assignments and the
   other pages. Every page past the login uses requireLogin, and every query
   in lib/ checks user_id, so another user's course or assignment is a 404.
2. Database: SQLite with the tables in db/migrations. db/migrate.js runs the
   ones that haven't run yet and keeps track of them in schema_migrations.
   Sessions are stored in SQLite too so logins survive a restart.
3. Grade math: lib/grades.js works out each category's percent, the current
   grade (only counting categories with grades so far), the letter grade and
   the average needed on the rest. The same file runs in the browser so the
   grade calculator updates as you type.
4. Search: lib/assignments.js only adds the filters that are filled in, and
   every value is a query parameter. Keywords escape % and _ for LIKE.
5. Due dates are saved like "2026-11-20T23:59", the same as a datetime-local
   input, so there's no timezone converting.

The pages work on phones and pass the accessibility checks in
tests/polish.test.js (labels, one h1, heading order, alt text, and contrast on
the course badges). Unknown pages get a 404 page and server errors get a 500
page that doesn't show any details.

## Known Bugs or Issues

None known.

## Experience

The grade math was the hardest part. Working out what you need on the rest of
the class has to count categories that don't have anything in them yet, like
a final that hasn't been added. Writing it as base + slope * x made it simple
and it's tested against the example on the About page. Deploying to EC2 with
systemd and nginx was new for me, and so was keeping the session secret out of
the repo in .env.
