import { store } from "./store.ts";
import { server } from "./http.ts";
if (process.env.NODE_ENV === "production" || process.env.EITAA_TOKEN)
  throw Error("دمو فقط برای محیط محلی است");
export function demo(test = false) {
  const port = test ? 4174 : 4173,
    host = `127.0.0.1:${port}`,
    url = "http://" + host + "/";
  const s = store(test ? ":memory:" : "demo.sqlite", url);
  const names = ["سارا", "رضا", "مریم", "علی", "نگار"];
  if (!s.db.prepare("SELECT id FROM events LIMIT 1").get()) {
    const days = [1, 2, 3, 4].map((n) =>
      new Date(Date.now() + n * 86400000).toISOString().slice(0, 10),
    );
    const id = s.create("d0", {
      title: "دورهمی بچه‌های کتاب‌خوان",
      days,
      start: 960,
      end: 1140,
      step: 30,
      zone: "Asia/Tehran",
    });
    const invite = s.event("d0", id).link!.split("=")[1];
    [[1, 2, 6, 10, 14], [2, 6, 7, 10, 15], [], null].forEach((a, i) => {
      const uid = "d" + (i + 1);
      s.join(uid, invite);
      if (a) s.event(uid, id, "save", a);
    });
  }
  const head = `<script>const who=sessionStorage.who||'d0';window.Eitaa={WebApp:{initData:who}};addEventListener('DOMContentLoaded',()=>{const el=document.createElement('select');el.setAttribute('aria-label','کاربر آزمایشی');${JSON.stringify(names)}.forEach((n,i)=>el.add(new Option('دمو • '+n,'d'+i)));el.value=who;el.onchange=()=>{sessionStorage.who=el.value;location.reload()};document.querySelector('header').append(el)})</script>`;
  return server(
    s,
    (raw) =>
      /^d[0-4]$/.test(raw)
        ? { id: raw, name: names[Number(raw[1])], canWrite: false }
        : null,
    head,
    undefined,
    host,
  )
    .on("close", () => s.db.close())
    .listen(port, "127.0.0.1", () => console.log(url));
}
if (import.meta.main) demo();
