// Сховище сайту в SQLite (вбудований модуль node:sqlite, без нативних залежностей).
// Кожен розділ вмісту — окрема таблиця: ключові поля винесено в колонки для запитів,
// повний запис зберігається в колонці data (JSON), тож структура записів може розвиватися без міграцій.
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export const DB_PATH = resolve(process.env.DB_PATH || 'data/hospital.db');
const SCHEMA_VERSION = 1;

// Розділи вмісту: назва таблиці → поле-ідентифікатор і колонки, що дублюються з JSON для запитів.
const COLLECTIONS = {
  pages: { key: 'id', cols: ['slug', 'title'] },
  posts: { key: 'id', cols: ['slug', 'title', 'date'] },
  services: { key: 'id', cols: ['department', 'category', 'name', 'price'] },
  doctors: { key: 'id', cols: ['slug', 'name', 'position'] },
  teams: { key: 'slug', cols: ['title'] },
  projects: { key: 'id', cols: ['slug', 'title'] },
};

export function openDb(file = DB_PATH) {
  mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  migrate(db);
  return db;
}

function migrate(db) {
  const tables = Object.entries(COLLECTIONS).map(([name, { key, cols }]) => {
    const columns = [`${key} TEXT PRIMARY KEY`, ...cols.map(c => `${c} TEXT`),
      'sort_order INTEGER NOT NULL', 'data TEXT NOT NULL CHECK (json_valid(data))', 'updated_at TEXT NOT NULL'];
    return `CREATE TABLE IF NOT EXISTS ${name} (\n  ${columns.join(',\n  ')}\n);`;
  }).join('\n');
  db.exec(`
    ${tables}
    CREATE INDEX IF NOT EXISTS pages_slug ON pages(slug);
    CREATE INDEX IF NOT EXISTS posts_slug ON posts(slug);
    CREATE INDEX IF NOT EXISTS posts_date ON posts(date);
    CREATE INDEX IF NOT EXISTS services_department ON services(department, category);
    CREATE INDEX IF NOT EXISTS doctors_slug ON doctors(slug);
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS users (
      login TEXT PRIMARY KEY,
      role TEXT NOT NULL CHECK (role IN ('superadmin', 'editor')),
      hash TEXT NOT NULL,
      salt TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      must_change_password INTEGER NOT NULL DEFAULT 0,
      created_at TEXT,
      updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      time TEXT NOT NULL,
      ip TEXT,
      user TEXT,
      action TEXT NOT NULL,
      details TEXT
    );
    CREATE INDEX IF NOT EXISTS audit_time ON audit(time);
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      login TEXT NOT NULL,
      role TEXT NOT NULL,
      expires INTEGER NOT NULL
    );
  `);
  db.prepare('INSERT INTO meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING').run('schema_version', String(SCHEMA_VERSION));
}

export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

// ------------------------------------------------------------------ вміст

export function isContentEmpty(db) {
  return Object.keys(COLLECTIONS).every(t => !db.prepare(`SELECT 1 FROM ${t} LIMIT 1`).get());
}

export function getContent(db) {
  const out = {};
  for (const name of Object.keys(COLLECTIONS)) {
    out[name] = db.prepare(`SELECT data FROM ${name} ORDER BY sort_order`).all().map(r => JSON.parse(r.data));
  }
  for (const r of db.prepare("SELECT key, value FROM meta WHERE key LIKE 'content.%'").all()) {
    out[r.key.slice('content.'.length)] = JSON.parse(r.value);
  }
  return out;
}

/** Замінює весь вміст однією транзакцією (так само, як раніше перезаписувався content.json). */
export function saveContent(db, data) {
  const now = new Date().toISOString();
  transaction(db, () => {
    for (const [name, { key, cols }] of Object.entries(COLLECTIONS)) {
      db.exec(`DELETE FROM ${name}`);
      const fields = [key, ...cols, 'sort_order', 'data', 'updated_at'];
      const insert = db.prepare(`INSERT INTO ${name} (${fields.join(', ')}) VALUES (${fields.map(() => '?').join(', ')})`);
      const seen = new Set();
      (Array.isArray(data[name]) ? data[name] : []).forEach((item, i) => {
        const id = String(item[key] ?? '');
        if (!id) throw new Error(`Запис без «${key}» у розділі ${name} (позиція ${i + 1})`);
        if (seen.has(id)) throw new Error(`Повторюваний «${key}» у розділі ${name}: ${id}`);
        seen.add(id);
        insert.run(id, ...cols.map(c => item[c] == null ? null : String(item[c])), i, JSON.stringify(item), now);
      });
    }
    db.exec("DELETE FROM meta WHERE key LIKE 'content.%'");
    const meta = db.prepare('INSERT INTO meta(key, value) VALUES (?, ?)');
    for (const [k, v] of Object.entries(data)) {
      if (!(k in COLLECTIONS)) meta.run('content.' + k, JSON.stringify(v));
    }
  });
}

// ------------------------------------------------------------------ користувачі

const userFromRow = r => ({
  login: r.login, role: r.role, hash: r.hash, ...(r.salt ? { salt: r.salt } : {}),
  active: Boolean(r.active), mustChangePassword: Boolean(r.must_change_password),
  createdAt: r.created_at, updatedAt: r.updated_at,
});

export function readUsers(db) {
  return db.prepare('SELECT * FROM users ORDER BY created_at, login').all().map(userFromRow);
}

/** Зберігає повний список користувачів (як раніше users.json). */
export function saveUsers(db, users) {
  transaction(db, () => {
    db.exec('DELETE FROM users');
    const insert = db.prepare(`INSERT INTO users (login, role, hash, salt, active, must_change_password, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const u of users) {
      insert.run(u.login, u.role === 'superadmin' ? 'superadmin' : 'editor', u.hash, u.salt || null,
        u.active === false ? 0 : 1, u.mustChangePassword ? 1 : 0, u.createdAt || null, u.updatedAt || null);
    }
    // Сесії видалених або перейменованих користувачів більше не дійсні.
    db.exec('DELETE FROM sessions WHERE login NOT IN (SELECT login FROM users)');
  });
}

// ------------------------------------------------------------------ журнал дій

export function addAudit(db, { time, ip, user, action, details }) {
  db.prepare('INSERT INTO audit (time, ip, user, action, details) VALUES (?, ?, ?, ?, ?)')
    .run(time || new Date().toISOString(), ip || '', user || '—', action, details || '');
}

export function listAudit(db, limit = 500) {
  return db.prepare('SELECT time, ip, user, action, details FROM audit ORDER BY id DESC LIMIT ?').all(limit)
    .map(r => ({ ...r }));
}

// ------------------------------------------------------------------ сесії
// У базі зберігається лише SHA-256 від токена: витік файлу бази не дає змоги увійти чужою сесією.

const tokenHash = token => createHash('sha256').update(String(token)).digest('hex');

export function sessionStore(db) {
  return {
    get(token) {
      if (!token) return undefined;
      const r = db.prepare('SELECT login, role, expires FROM sessions WHERE token_hash = ?').get(tokenHash(token));
      return r ? { login: r.login, role: r.role, expires: Number(r.expires) } : undefined;
    },
    set(token, { login, role, expires }) {
      db.prepare(`INSERT INTO sessions (token_hash, login, role, expires) VALUES (?, ?, ?, ?)
        ON CONFLICT(token_hash) DO UPDATE SET login = excluded.login, role = excluded.role, expires = excluded.expires`)
        .run(tokenHash(token), login, role, expires);
    },
    delete(token) {
      if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash(token));
    },
    purgeExpired() {
      db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
    },
  };
}

// ------------------------------------------------------------------ перенесення з JSON-файлів

/** Заповнює порожні таблиці з data/content.json, data/users.json і data/audit.jsonl. */
export function seedFromFiles(db, { force = false, dir = resolve('data') } = {}) {
  const report = {};
  const contentFile = resolve(dir, 'content.json');
  if ((force || isContentEmpty(db)) && existsSync(contentFile)) {
    const data = JSON.parse(readFileSync(contentFile, 'utf8'));
    saveContent(db, data);
    report.content = Object.fromEntries(Object.keys(COLLECTIONS).map(k => [k, (data[k] || []).length]));
  }
  const usersFile = resolve(dir, 'users.json');
  if (!db.prepare('SELECT 1 FROM users LIMIT 1').get() && existsSync(usersFile)) {
    const users = JSON.parse(readFileSync(usersFile, 'utf8'));
    if (Array.isArray(users) && users.length) {
      saveUsers(db, users);
      report.users = users.length;
    }
  }
  const auditFile = resolve(dir, 'audit.jsonl');
  if (!db.prepare('SELECT 1 FROM audit LIMIT 1').get() && existsSync(auditFile)) {
    const lines = readFileSync(auditFile, 'utf8').split('\n').filter(Boolean);
    transaction(db, () => {
      for (const line of lines) {
        try { addAudit(db, JSON.parse(line)); } catch { /* пошкоджений рядок пропускаємо */ }
      }
    });
    report.audit = lines.length;
  }
  return report;
}
