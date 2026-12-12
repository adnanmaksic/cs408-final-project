// Runs the db/migrations/*.sql files that haven't run yet (npm run db:migrate)
// schema_migrations keeps track of which ones already ran
const fs = require("fs");
const path = require("path");
const { getDb } = require("../lib/db");

const MIGRATIONS_DIR = path.join(__dirname, "migrations");


function migrate(db = getDb(), { log = () => {} } = {}) {
    db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
        name       TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    )`);

    const applied = new Set(db.prepare("SELECT name FROM schema_migrations").pluck().all());
    const files = fs.readdirSync(MIGRATIONS_DIR).sort();
    const pending = [];

    for (const file of files) {
        if (!file.endsWith(".sql") || applied.has(file)) {
            continue;
        }
        const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
        db.transaction(() => {
            db.exec(sql);
            db.prepare("INSERT INTO schema_migrations (name) VALUES (?)").run(file);
        })();
        log(`applied ${file}`);
        pending.push(file);
    }
    return pending;
}


if (require.main === module) {
    const done = migrate(getDb(), { log: (msg) => console.log(`    ${msg}`) });
    if (done.length > 0) {
        console.log(`Database migrated (${done.length} new).`);
    } else {
        console.log("Database is up to date.");
    }
}


module.exports = { migrate };
