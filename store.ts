import { DatabaseSync } from "node:sqlite";
import { randomBytes, randomUUID } from "node:crypto";
import {
  lengths,
  zones,
  size,
  type Plan,
  type View,
  type Home,
} from "./shared.ts";
import type { Identity } from "./auth.ts";
export class Problem extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
function check(ok: unknown): asserts ok {
  if (!ok)
    throw new Problem(
      400,
      "اطلاعات نامعتبر است. بازه باید مضرب طول خانه باشد.",
    );
}
function deny(): never {
  throw new Problem(403, "دسترسی ندارید یا دعوت لغو شده است.");
}
const key = () => randomBytes(24).toString("hex");
function validate({ title, zone, start, end, step, days }: Plan): Plan {
  check(
    typeof title === "string" &&
      title.trim() &&
      title.length <= 80 &&
      zones.includes(zone) &&
      lengths.includes(step) &&
      Number.isInteger(start) &&
      Number.isInteger(end) &&
      start >= 0 &&
      end <= 1440 &&
      end > start &&
      (end - start) % step === 0,
  );
  check(
    Array.isArray(days) &&
      days.length > 0 &&
      days.length <= 14 &&
      new Set(days).size === days.length &&
      days.every(
        (d) =>
          typeof d === "string" &&
          /^20\d\d-\d\d-\d\d$/.test(d) &&
          d >= "2024-01-01" &&
          Number.isFinite(Date.parse(d)) &&
          new Date(d).toISOString().startsWith(d + "T"),
      ),
  );
  return { title: title.trim(), zone, start, end, step, days: days.sort() };
}
export function store(path: string, base: string) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=4000;
 CREATE TABLE IF NOT EXISTS users(uid TEXT PRIMARY KEY, welcome TEXT DEFAULT 'none');
 CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,owner TEXT NOT NULL,plan TEXT NOT NULL,invite TEXT UNIQUE NOT NULL);
 CREATE TABLE IF NOT EXISTS members(event TEXT REFERENCES events(id),uid TEXT NOT NULL,answer TEXT,PRIMARY KEY(event,uid));`);
  function home(u: Identity, notify?: (id: string) => Promise<boolean>): Home {
    const first = !!db
      .prepare("INSERT OR IGNORE INTO users(uid) VALUES(?)")
      .run(u.id).changes;
    if (
      u.canWrite &&
      notify &&
      db
        .prepare(
          "UPDATE users SET welcome='pending' WHERE uid=? AND welcome='none'",
        )
        .run(u.id).changes
    ) {
      void notify(u.id)
        .catch(() => false)
        .then((ok) => {
          db.prepare("UPDATE users SET welcome=? WHERE uid=?").run(
            ok ? "sent" : "failed",
            u.id,
          );
          if (!ok) console.error("ارسال خوش‌آمد ناموفق بود");
        });
    }
    const rows = db
      .prepare(
        `SELECT id,owner,plan,answer FROM events JOIN members ON event=id WHERE uid=? ORDER BY events.rowid DESC`,
      )
      .all(u.id);
    return {
      first,
      name: u.name,
      events: rows.map((r) => ({
        id: String(r.id),
        title: JSON.parse(String(r.plan)).title,
        answered: r.answer !== null,
        owner: r.owner === u.id,
      })),
    };
  }
  function create(uid: string, input: Plan) {
    const plan = validate(input),
      id = randomUUID();
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare("INSERT INTO events VALUES(?,?,?,?)").run(
        id,
        uid,
        JSON.stringify(plan),
        key(),
      );
      db.prepare("INSERT INTO members(event,uid) VALUES(?,?)").run(id, uid);
      db.exec("COMMIT");
      return id;
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }
  function join(uid: string, invite: string) {
    check(typeof invite === "string");
    const r = db
      .prepare(
        `INSERT INTO members(event,uid) SELECT id,? FROM events WHERE invite=? ON CONFLICT(event,uid) DO UPDATE SET uid=excluded.uid RETURNING event`,
      )
      .get(uid, invite);
    if (!r) deny();
    return String(r.event);
  }
  function event(
    uid: string,
    id: string,
    action = "view",
    slots?: number[],
  ): View {
    check(typeof id === "string");
    const r = db
      .prepare(
        "SELECT * FROM events JOIN members ON event=id WHERE id=? AND uid=?",
      )
      .get(id, uid);
    if (!r) deny();
    const plan: Plan = JSON.parse(String(r.plan));
    const counts: number[] = Array(size(plan)).fill(0);
    if (action === "rotate") {
      if (r.owner !== uid) deny();
      r.invite = key();
      db.prepare("UPDATE events SET invite=? WHERE id=?").run(r.invite, id);
    }
    if (action === "save") {
      check(
        Array.isArray(slots) &&
          slots.length <= counts.length &&
          new Set(slots).size === slots.length &&
          slots.every(
            (i) => Number.isInteger(i) && i >= 0 && i < counts.length,
          ),
      );
      db.prepare("UPDATE members SET answer=? WHERE event=? AND uid=?").run(
        JSON.stringify(slots),
        id,
        uid,
      );
    }
    const members = db
      .prepare("SELECT uid,answer FROM members WHERE event=?")
      .all(id);
    let answered = 0,
      mine = null;
    for (const m of members) {
      if (m.answer === null) continue;
      answered++;
      const a: number[] = JSON.parse(String(m.answer));
      if (m.uid === uid) mine = a;
      for (const i of a) counts[i]++;
    }
    const max = Math.max(...counts);
    return {
      ...plan,
      id,
      mine,
      counts,
      answered,
      members: members.length,
      best: max ? counts.flatMap((c, i) => (c === max ? [i] : [])) : [],
      link: r.owner === uid ? base + "?startapp=" + r.invite : undefined,
    };
  }
  return { db, home, create, join, event };
}
