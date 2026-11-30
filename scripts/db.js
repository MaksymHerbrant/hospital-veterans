// Керування базою SQLite (data/hospital.db).
//   npm run db:import            — заповнити порожню базу з data/content.json, users.json, audit.jsonl
//   npm run db:import -- --force — перезаписати вміст сайту з data/content.json (користувачі й журнал не чіпаються)
//   npm run db:export            — зберегти вміст бази в data/content.json (для git і резервних копій)
//   npm run db:stats             — кількість записів у таблицях
import { writeFileSync, renameSync, copyFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { openDb, seedFromFiles, getContent, DB_PATH } from '../lib/db.js';

const [command = 'stats', ...flags] = process.argv.slice(2);
const db = openDb();

if (command === 'import') {
  const force = flags.includes('--force');
  if (force && existsSync(DB_PATH)) {
    const backup = DB_PATH.replace(/\.db$/, `.backup-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
    db.exec(`VACUUM INTO '${backup.replace(/'/g, "''")}'`);
    console.log('Резервна копія бази:', backup);
  }
  const report = seedFromFiles(db, { force });
  console.log(Object.keys(report).length ? report : 'Нічого не перенесено: база вже заповнена (для перезапису вмісту додайте --force).');
} else if (command === 'export') {
  const file = resolve(flags[0] || 'data/content.json');
  if (existsSync(file)) copyFileSync(file, file.replace(/\.json$/, `.backup-${Date.now()}.json`));
  const tmp = file + '.tmp';
  writeFileSync(tmp, JSON.stringify(getContent(db), null, 2));
  renameSync(tmp, file);
  console.log('Вміст збережено в', file);
} else if (command === 'stats') {
  for (const t of ['pages', 'posts', 'services', 'doctors', 'teams', 'projects', 'users', 'audit', 'sessions']) {
    console.log(t.padEnd(10), db.prepare(`SELECT count(*) AS n FROM ${t}`).get().n);
  }
} else {
  console.error('Невідома команда. Доступні: import [--force], export [файл], stats');
  process.exitCode = 1;
}
db.close();
