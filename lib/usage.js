// Брояч на прочетените редове в D1 – за да се вижда кое изразходва дневния лимит.
// Събира в паметта и записва в таблицата usage най-много веднъж на минута (един ред на действие и ден).
const acc = new Map();
let lastFlush = Date.now();

function add(key, meta) {
  const r = (meta && (meta.rows_read ?? meta.rowsRead)) || 0;
  const a = acc.get(key) || { req: 0, rows: 0 };
  a.rows += r;
  acc.set(key, a);
}
export function countRequest(key) {
  const a = acc.get(key) || { req: 0, rows: 0 };
  a.req++;
  acc.set(key, a);
}

// Обвива базата: всяка заявка към нея добавя прочетените редове към „key“
export function meterDB(db, key) {
  const wrap = st => {
    const all = st.all.bind(st), run = st.run.bind(st), bind = st.bind.bind(st);
    st.all = async (...a) => { const r = await all(...a); add(key, r.meta); return r; };
    st.run = async (...a) => { const r = await run(...a); add(key, r.meta); return r; };
    // first() не връща meta – минава през all()
    st.first = async col => { const r = await st.all(); const row = r.results[0] ?? null; return col ? (row ? row[col] ?? null : null) : row; };
    st.bind = (...a) => wrap(bind(...a));
    return st;
  };
  return {
    prepare: sql => wrap(db.prepare(sql)),
    batch: async list => { const res = await db.batch(list); for (const r of res) add(key, r.meta); return res; },
    exec: (...a) => db.exec(...a),
    dump: (...a) => db.dump(...a),
  };
}

export async function flushUsage(env, force) {
  if (!acc.size || (!force && Date.now() - lastFlush < 60000)) return;
  lastFlush = Date.now();
  const day = new Date().toISOString().slice(0, 10);
  const items = [...acc.entries()];
  acc.clear();
  try {
    await env.DB.batch(items.map(([k, v]) => env.DB.prepare(
      "INSERT INTO usage (day, route, req, rows) VALUES (?, ?, ?, ?) ON CONFLICT(day, route) DO UPDATE SET req = req + excluded.req, rows = rows + excluded.rows"
    ).bind(day, k.slice(0, 60), v.req, v.rows)));
  } catch (e) {
    // таблицата още я няма или базата е недостъпна – връщаме числата за следващия път
    for (const [k, v] of items) { const a = acc.get(k) || { req: 0, rows: 0 }; a.req += v.req; a.rows += v.rows; acc.set(k, a); }
  }
}
