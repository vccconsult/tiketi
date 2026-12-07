// Общ сървърен код за Cloudflare Pages Functions.
export const CATEGORIES = ["Алармена система","Видеонаблюдение","Контрол на достъпа","Пожароизвестяване","Домофонна система","Мрежа / комуникация","Друго"];
export const STATUSES = ["new","work","wait","done"];   // „Затворен“ е премахнат – всичко приключено е „Решен“
// Сервизна бланка (ремонт): статусите са складови операции – код и движение (SW сервизен склад, MW главен склад)
export const REPAIR_STATUSES = ["s0","s1300","s3400","ssent","s1400","s3300","s1401","s3301"];
// Процедура: със замяна 1300 → 3400 зачислено към Риека → 3301 ново към клиента → изпращане към Риека (с дата, без движение) → 1401
// без замяна 1300 → 3400 → изпращане към Риека → 1400 → 3300
export const REPAIR_PATH = { yes: ["s0","s1300","s3400","s3301","ssent","s1401"], no: ["s0","s1300","s3400","ssent","s1400","s3300"] };
export const STATUS_LABELS = { new: "Нов", work: "В работа", wait: "Чака клиент", done: "Решен", closed: "Затворен",
  s0: "Регистриран (без складово движение)", s1300: "1300 Получено дефектно у-во (+SW)", s3400: "3400 Зачислено към Риека (-SW)", ssent: "Изпращане към Риека", s1400: "1400 Получено отремонтирано (+SW)",
  s3300: "3300 Ремонтирано към клиента (-SW)", s1401: "1401 Връщане от Риека към гл. склад (+MW)", s3301: "3301 Ново/заместващо към клиента (-MW)",
  // стари статуси – само за историята
  lv_wait: "Изчаква одобрение", lv_ok: "Одобрена", lv_no: "Отказана", lv_cancel: "Отменена",
  received: "Прието", processed: "Обработено", sent: "Пратено на Риека", returned: "Върнато от Риека", stocked: "Заведено в склада" };
/* ---------- календар: отсъствия ---------- */
// approval: отива като тикет към отдел „Управител“ и чака одобрение
export const ABSENCE_TYPES = {
  vacation: { l: "Платена отпуска", approval: true }, unpaid: { l: "Неплатена отпуска", approval: true },
  sick: { l: "Болничен", approval: false }, dayoff: { l: "Почивен ден", approval: false },
  trip: { l: "Командировка", approval: false }, other: { l: "Друго", approval: false },
};
export const MANAGER_DEPT = "Управител";
// Православен Великден (по Юлианския календар + 13 дни, вярно за 1900–2099)
function easter(y) {
  const a = y % 4, b = y % 7, c = y % 19, d = (19 * c + 15) % 30, e = (2 * a + 4 * b - d + 34) % 7;
  const m = Math.floor((d + e + 114) / 31), day = ((d + e + 114) % 31) + 1;
  return new Date(Date.UTC(y, m - 1, day + 13));
}
const isoD = d => d.toISOString().slice(0, 10);
const addD = (d, n) => new Date(d.getTime() + n * 864e5);
// Официални празници в България; почивен ден, паднал се в събота/неделя, се пренася на следващия работен (без Великден)
export function holidaysBG(y) {
  const fixed = [["01-01", "Нова година"], ["03-03", "Освобождението на България"], ["05-01", "Ден на труда"], ["05-06", "Гергьовден"],
    ["05-24", "Ден на писмеността"], ["09-06", "Съединението"], ["09-22", "Независимостта"], ["12-24", "Бъдни вечер"], ["12-25", "Коледа"], ["12-26", "Коледа"]];
  const h = new Map(fixed.map(([md, n]) => [`${y}-${md}`, n]));
  const e = easter(y);
  [[-2, "Велики петък"], [-1, "Велика събота"], [0, "Великден"], [1, "Великден"]].forEach(([k, n]) => h.set(isoD(addD(e, k)), n));
  const wk = d => { const w = d.getUTCDay(); return w === 0 || w === 6; };
  for (const [md, n] of fixed) {
    const d = new Date(`${y}-${md}T00:00:00Z`);
    if (!wk(d)) continue;
    let x = addD(d, 1);
    while (wk(x) || h.has(isoD(x))) x = addD(x, 1);
    h.set(isoD(x), `${n} (пренесен)`);
  }
  return h;
}
export function workDays(from, to) {
  let n = 0, d = new Date(from + "T00:00:00Z"); const end = new Date(to + "T00:00:00Z"), cache = {};
  while (d <= end) {
    const y = d.getUTCFullYear(); cache[y] ||= holidaysBG(y);
    const w = d.getUTCDay(); if (w !== 0 && w !== 6 && !cache[y].has(isoD(d))) n++;
    d = addD(d, 1);
  }
  return n;
}
// Версия на приложението – трябва да съвпада с APP_V в public/assets/app.js.
// Отворени стари раздели се презареждат сами, когато видят нова версия.
export const APP_VERSION = "37";
export const SESSION_IDLE_MS = 8 * 60 * 60 * 1000;   // 8 часа без активност
export const LOGIN_MAX_FAILS = 5;
export const FILE_MAX_BYTES = 10 * 1024 * 1024;   // 10 MB на файл
export const FILE_CHUNK = 900 * 1024;
export const FILES_PER_TICKET = 30;                    // за 15 минути
const COOKIE = "tk_sess";
const PBKDF2_ITER = 100000;

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE COLLATE NOCASE, full_name TEXT NOT NULL, pass TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user', active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires_at INTEGER NOT NULL, created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS login_attempts (username TEXT NOT NULL, ip TEXT NOT NULL, at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_attempts_user ON login_attempts(username, at)`,
  `CREATE INDEX IF NOT EXISTS idx_attempts_ip ON login_attempts(ip, at)`,
  `CREATE TABLE IF NOT EXISTS companies (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, eik TEXT NOT NULL DEFAULT '', vat TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '', contact_person TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', sites TEXT NOT NULL DEFAULT '', contract TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS tickets (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT NOT NULL, company_id INTEGER REFERENCES companies(id), site TEXT NOT NULL DEFAULT '', category TEXT NOT NULL, priority INTEGER NOT NULL DEFAULT 2, status TEXT NOT NULL DEFAULT 'new', reporter_id INTEGER NOT NULL REFERENCES users(id), assignee_id INTEGER REFERENCES users(id), created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_tickets_company ON tickets(company_id)`,
  `CREATE TABLE IF NOT EXISTS ticket_log (id INTEGER PRIMARY KEY AUTOINCREMENT, ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE, user_id INTEGER NOT NULL, at TEXT NOT NULL, type TEXT NOT NULL, data TEXT NOT NULL DEFAULT '{}')`,
  `CREATE INDEX IF NOT EXISTS idx_log_ticket ON ticket_log(ticket_id)`,
  `CREATE TABLE IF NOT EXISTS departments (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE COLLATE NOCASE, created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS categories (id INTEGER PRIMARY KEY AUTOINCREMENT, department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE CASCADE, name TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0)`,
  `CREATE INDEX IF NOT EXISTS idx_cat_dept ON categories(department_id)`,
  `CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)`,
  // Прикачени файлове – пазят се в базата на части до ~1 MB (ограничение на D1 за един ред)
  `CREATE TABLE IF NOT EXISTS files (id INTEGER PRIMARY KEY AUTOINCREMENT, ticket_id INTEGER NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL, user_id INTEGER NOT NULL, at TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_files_ticket ON files(ticket_id)`,
  // Известия в системата (звънчето)
  `CREATE TABLE IF NOT EXISTS notifications (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, ticket_id INTEGER NOT NULL, type TEXT NOT NULL, by_id INTEGER NOT NULL, data TEXT NOT NULL DEFAULT '{}', at TEXT NOT NULL, read INTEGER NOT NULL DEFAULT 0)`,
  `CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, read)`,
  // изтрити тикети – за да научат и другите отворени браузъри
  `CREATE TABLE IF NOT EXISTS tombstones (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, ref_id INTEGER NOT NULL, at TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_notif_user_id ON notifications(user_id, id)`,
  `CREATE TABLE IF NOT EXISTS absences (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, type TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL, days INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL, ticket_id INTEGER, created_by INTEGER NOT NULL, decided_by INTEGER, decided_at TEXT, decision_note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_abs_dates ON absences(end_date)`,
  `CREATE INDEX IF NOT EXISTS idx_abs_ticket ON absences(ticket_id)`,
  `CREATE TABLE IF NOT EXISTS usage (day TEXT NOT NULL, route TEXT NOT NULL, req INTEGER NOT NULL DEFAULT 0, rows INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, route))`,
  `CREATE INDEX IF NOT EXISTS idx_tickets_upd ON tickets(updated_at)`,
  `CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status)`,
  `CREATE TABLE IF NOT EXISTS file_chunks (file_id INTEGER NOT NULL, idx INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (file_id, idx))`,
];
// Колони, добавени след първата версия (за вече инсталирани системи)
const COLUMNS = [["users", "department_id", "INTEGER"], ["tickets", "department_id", "INTEGER"],
  ["departments", "form", "TEXT NOT NULL DEFAULT 'standard'"],
  ["tickets", "kind", "TEXT NOT NULL DEFAULT 'ticket'"], ["tickets", "client_name", "TEXT NOT NULL DEFAULT ''"],
  ["tickets", "product", "TEXT NOT NULL DEFAULT ''"], ["tickets", "serial", "TEXT NOT NULL DEFAULT ''"],
  ["tickets", "replaced", "INTEGER"], ["tickets", "new_serial", "TEXT NOT NULL DEFAULT ''"],
  ["tickets", "issued", "INTEGER NOT NULL DEFAULT 0"], ["tickets", "issue_doc", "TEXT NOT NULL DEFAULT ''"],
  ["users", "email", "TEXT NOT NULL DEFAULT ''"], ["users", "notify", "INTEGER NOT NULL DEFAULT 1"],
  ["tickets", "invoice_date", "TEXT NOT NULL DEFAULT ''"], ["tickets", "sent_date", "TEXT NOT NULL DEFAULT ''"],
  ["tickets", "repair_price", "TEXT NOT NULL DEFAULT ''"], ["tickets", "client_notified", "INTEGER"], ["tickets", "notified_at", "TEXT NOT NULL DEFAULT ''"],
  ["tickets", "price_decision", "TEXT NOT NULL DEFAULT ''"], ["tickets", "price_decided_at", "TEXT NOT NULL DEFAULT ''"]];

export const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
export const maxUsers = env => Math.max(1, parseInt(env.MAX_USERS || "7", 10) || 7);

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers } });
}
export class HttpError extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }
export const fail = (msg, status = 400) => { throw new HttpError(msg, status); };

/* ---------- crypto ---------- */
const enc = new TextEncoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
export const sha256 = async s => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));

async function pbkdf2(password, salt, iter) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, key, 256);
}
export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${PBKDF2_ITER}$${b64(salt)}$${b64(await pbkdf2(password, salt, PBKDF2_ITER))}`;
}
export async function verifyPassword(password, stored) {
  const [alg, iter, salt, hash] = String(stored || "").split("$");
  if (alg !== "pbkdf2") return false;
  const got = new Uint8Array(await pbkdf2(password, unb64(salt), parseInt(iter, 10)));
  const want = unb64(hash);
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i];
  return diff === 0;
}
// Фиктивен хеш, за да отнема еднакво време и при несъществуващ потребител
let dummyHash = null;
export async function dummyVerify(password) { dummyHash ||= await hashPassword("dummy-" + Math.random()); await verifyPassword(password, dummyHash); return false; }

/* ---------- sessions ---------- */
function getCookie(request, name) {
  const c = request.headers.get("Cookie") || "";
  for (const part of c.split(/;\s*/)) { const i = part.indexOf("="); if (i > 0 && part.slice(0, i) === name) return part.slice(i + 1); }
  return null;
}
export async function createSession(env, userId) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .bind(await sha256(token), userId, Date.now() + SESSION_IDLE_MS, nowIso()).run();
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${30 * 24 * 3600}`;
}
export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

// Проверените сесии се помнят 60 сек в паметта на сървъра – пести по едно четене от базата на всяка заявка
const SESS_CACHE = new Map();
export const forgetSession = th => SESS_CACHE.delete(th);
export async function sessionUser(request, env) {
  const token = getCookie(request, COOKIE);
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const th = await sha256(token);
  const hit = SESS_CACHE.get(th);
  if (hit && hit.until > Date.now()) return hit.user;
  let row;
  try {
    row = await env.DB.prepare("SELECT s.expires_at, u.id, u.username, u.full_name, u.role, u.active FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?").bind(th).first();
  } catch { return null; }
  if (!row) return null;
  const now = Date.now();
  if (row.expires_at < now || !row.active) { await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(th).run(); return null; }
  // Плъзгащо изтичане: подновяваме най-много веднъж на 5 минути
  if (row.expires_at - now < SESSION_IDLE_MS - 5 * 60 * 1000) {
    await env.DB.prepare("UPDATE sessions SET expires_at = ? WHERE token_hash = ?").bind(now + SESSION_IDLE_MS, th).run();
  }
  const user = { id: row.id, username: row.username, name: row.full_name, isAdmin: row.role === "admin", tokenHash: th };
  if (SESS_CACHE.size > 500) SESS_CACHE.clear();
  SESS_CACHE.set(th, { user, until: now + 60000 });
  return user;
}
// Общ брояч на промените: всяко записващо действие го увеличава. Проверката за промени чете само него (1 ред).
export const bumpRev = env => env.DB.prepare("INSERT INTO meta (k, v) VALUES ('rev', '1') ON CONFLICT(k) DO UPDATE SET v = CAST(v AS INTEGER) + 1");

// Сменя се при всяка промяна на структурата – иначе проверката е само един ред
const SCHEMA_VERSION = "2026-12-01b";
export async function ensureSchema(env) {
  try {
    const v = await env.DB.prepare("SELECT v FROM meta WHERE k = 'schema_v'").first();
    if (v && v.v === SCHEMA_VERSION) return;
  } catch { /* таблицата meta още я няма – първо пускане */ }
  await env.DB.batch(SCHEMA.map(s => env.DB.prepare(s)));
  for (const [t, c, type] of COLUMNS) {
    const cols = (await env.DB.prepare(`PRAGMA table_info(${t})`).all()).results.map(r => r.name);
    if (!cols.includes(c)) await env.DB.prepare(`ALTER TABLE ${t} ADD COLUMN ${c} ${type}`).run();
  }
  // Еднократно: отдел „Сервиз“ с досегашните категории; старите тикети отиват в него
  if (!(await env.DB.prepare("SELECT v FROM meta WHERE k = 'departments_seeded'").first())) {
    const now = nowIso();
    let d = await env.DB.prepare("SELECT id FROM departments ORDER BY id LIMIT 1").first();
    if (!d) {
      const r = await env.DB.prepare("INSERT INTO departments (name, created_at) VALUES ('Сервиз', ?)").bind(now).run();
      d = { id: r.meta.last_row_id };
      await env.DB.batch(CATEGORIES.map((c, i) => env.DB.prepare("INSERT INTO categories (department_id, name, sort) VALUES (?, ?, ?)").bind(d.id, c, i)));
    }
    await env.DB.batch([
      env.DB.prepare("UPDATE tickets SET department_id = ? WHERE department_id IS NULL").bind(d.id),
      env.DB.prepare("INSERT OR REPLACE INTO meta (k, v) VALUES ('departments_seeded', ?)").bind(now),
    ]);
  }
  // Еднократно: „Затворен“ става „Решен“
  if (!(await env.DB.prepare("SELECT v FROM meta WHERE k = 'closed_to_done'").first())) {
    await env.DB.batch([
      env.DB.prepare("UPDATE tickets SET status = 'done' WHERE status = 'closed' AND kind <> 'repair'"),
      env.DB.prepare("INSERT OR REPLACE INTO meta (k, v) VALUES ('closed_to_done', ?)").bind(nowIso()),
    ]);
  }
  // Еднократно: старите сервизни статуси към новите складови операции
  if (!(await env.DB.prepare("SELECT v FROM meta WHERE k = 'repair_status_v2'").first())) {
    await env.DB.batch([
      env.DB.prepare(`UPDATE tickets SET status = CASE status WHEN 'received' THEN 's1300' WHEN 'processed' THEN 's1300' WHEN 'sent' THEN 's3400'
        WHEN 'returned' THEN 's1400' WHEN 'stocked' THEN 's1401' ELSE status END WHERE kind = 'repair'`),
      env.DB.prepare("INSERT OR REPLACE INTO meta (k, v) VALUES ('repair_status_v2', ?)").bind(nowIso()),
    ]);
  }
  // Еднократно: отдел „Управител“ – към него отиват заявките за отпуска
  if (!(await env.DB.prepare("SELECT v FROM meta WHERE k = 'mgr_dept_seeded'").first())) {
    await env.DB.batch([
      env.DB.prepare("INSERT OR IGNORE INTO departments (name, created_at, form) VALUES (?, ?, 'standard')").bind(MANAGER_DEPT, nowIso()),
      env.DB.prepare("INSERT OR REPLACE INTO meta (k, v) VALUES ('mgr_dept_seeded', ?)").bind(nowIso()),
      env.DB.prepare("INSERT INTO meta (k, v) VALUES ('cfg_rev', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(String(Date.now())),
    ]);
  }
  await env.DB.prepare("INSERT OR REPLACE INTO meta (k, v) VALUES ('schema_v', ?)").bind(SCHEMA_VERSION).run();
}
// Изпълнява се веднъж на стартиране на сървъра.
// Пази само „готово“ (true/false), не обещание: Cloudflare не позволява обещание от една заявка да се чака в друга.
let migratedOk = false;
export async function migrateOnce(env) {
  if (migratedOk) return;
  await ensureSchema(env);
  migratedOk = true;
}
// Грешка в базата НЕ трябва да изглежда като „няма потребители“ (иначе се показва първоначалната настройка)
export async function userCount(env) {
  try { return (await env.DB.prepare("SELECT COUNT(*) AS n FROM users").first()).n; }
  catch (e) { if (/no such table/i.test(String(e.message || e))) return 0; throw e; }
}
export function dbErrorText(e) {
  const m = String((e && e.message) || e);
  if (/daily row read limit|row (read|write) limit|exceeded/i.test(m))
    return "Дневният лимит на безплатния план на Cloudflare D1 е изчерпан. Данните са запазени – системата ще проработи след 02:00 ч. българско време (полунощ UTC) или веднага след преминаване към платения план на Cloudflare.";
  return "Базата данни временно не отговаря: " + m;
}
export const clientIp = request => request.headers.get("CF-Connecting-IP") || "local";
export const str = (v, max) => String(v ?? "").trim().slice(0, max);
export const validUsername = u => /^[A-Za-z0-9._-]{3,50}$/.test(u);
