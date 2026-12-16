import { zones, lengths, type Home, type View } from "./shared.ts";
type SDK = {
  initData: string;
  BackButton?: { show(): void; hide(): void; onClick(cb: () => void): void };
};
const sdk = (window as Window & { Eitaa?: { WebApp: SDK } }).Eitaa?.WebApp;
const $ = <T extends HTMLElement = HTMLElement>(q: string) =>
  document.querySelector<T>(q)!;
const main = $("main"),
  back = sdk?.BackButton;
const esc = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const fa = (x: number | string) =>
  String(x).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d]);
const time = (n: number) =>
  fa(
    [Math.floor(n / 60), n % 60]
      .map((i) => String(i).padStart(2, "0"))
      .join(":"),
  );
const day = (s: string) =>
  new Date(s).toLocaleDateString("fa-IR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
let timer = 0,
  dirty = false,
  busy = false,
  internal = false;
function toast(msg: string) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(timer);
  timer = window.setTimeout(() => (t.hidden = true), 3400);
}
async function api<T>(action: string, body: object = {}): Promise<T> {
  const res = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, raw: sdk?.initData, ...body }),
  });
  const r = await res.json();
  if (!res.ok) throw Error(r.error);
  return r;
}
async function run(task: () => Promise<void>) {
  if (busy) return;
  busy = true;
  main.inert = true;
  try {
    await task();
  } catch (e) {
    const msg = e instanceof Error ? e.message : "اتصال برقرار نشد";
    if (!$("#user").textContent) main.textContent = msg;
    toast(msg);
  } finally {
    busy = false;
    main.inert = false;
  }
}
function leave() {
  return !dirty || confirm("تغییرهای ذخیره‌نشده کنار گذاشته شوند؟");
}
function goBack() {
  if (internal && leave()) void run(() => home(false));
}
try {
  back?.onClick?.(goBack);
} catch {}
function page(html: string, inside = true) {
  dirty = false;
  internal = inside;
  main.innerHTML =
    (inside
      ? '<button class="bare" id="back">→ &nbsp; بازگشت به قرارها</button>'
      : "") + html;
  if (inside) $("#back").onclick = goBack;
  try {
    if (inside) back?.show?.();
    else back?.hide?.();
  } catch {}
  window.scrollTo(0, 0);
}
async function home(initial: boolean) {
  const h = await api<Home & { invite?: string }>("home");
  $("#user").textContent = h.name;
  if (h.first) {
    const w = $("#welcome");
    w.hidden = false;
    w.innerHTML =
      'به کی وقت داره خوش آمدی! یک قرار بساز یا لینک دعوت را باز کن. <button class="bare" aria-label="بستن">×</button>';
    $("#welcome button").onclick = () => (w.hidden = true);
  }
  page(
    `<section class="hero"><svg width="104" height="108" viewBox="0 0 104 108" aria-hidden="true"><g transform="rotate(-10 52 54)"><rect x="10" y="19" width="86" height="78" rx="15" fill="#91dfc1"/><rect x="6" y="13" width="86" height="78" rx="15" fill="#fffdf5"/><path stroke="#f8ab53" stroke-width="8" stroke-linecap="round" d="M27 8v16M70 8v16"/><path stroke="#a1d7cc" stroke-width="10" stroke-linecap="round" d="M25 45h1m21 0h1m21 0h1M25 66h1m21 0h1"/><circle cx="77" cy="76" r="22" fill="#ffbe62"/><path d="M66 76l8 8 14-17" fill="none" stroke="#133f40" stroke-width="5" stroke-linecap="round"/></g></svg><h1>یه وقت مشترک پیدا کنیم</h1><p>روزها را پیشنهاد بده و از بقیه بپرس کی آزادند.</p><button id="new">＋ ساخت قرار</button></section><h2>قرارهای من · ${fa(h.events.length)}</h2>${h.events.map((e) => `<button class="card" data-id="${e.id}"><span><b>${esc(e.title)}</b><small>${e.owner ? "سازنده" : "عضو"} · ${e.answered ? "پاسخ ثبت شده" : "منتظر پاسخ تو"}</small></span>‹</button>`).join("") || "<p>هنوز قراری نداری.</p>"}`,
    false,
  );
  $("#new").onclick = create;
  document
    .querySelectorAll<HTMLElement>("[data-id]")
    .forEach(
      (b) =>
        (b.onclick = () =>
          run(async () => draw(await api("view", { id: b.dataset.id })))),
    );
  const q = new URLSearchParams(location.search),
    invite = h.invite || q.get("tgWebAppStartParam") || q.get("startapp");
  if (initial && invite) draw(await api("join", { invite }));
}
function create() {
  page(
    `<h1>قرار تازه بساز</h1><form><label>عنوان<input name="title" placeholder="مثلاً پیاده‌روی گروهی" required maxlength="80"></label><label>منطقهٔ زمانی<select name="zone" dir="ltr">${zones.map((z) => `<option>${z}</option>`).join("")}</select></label><label for="date">روزهای پیشنهادی (تا ۱۴ روز، ورودی میلادی)</label><div class="row"><input type="date" min="2024-01-01" max="2099-12-31" id="date"><button type="button" id="add">افزودن</button></div><div id="days"></div><div class="row"><label>از ساعت<input type="time" name="start" value="16:00" required></label><label>تا ساعت<input type="time" name="end" value="19:00" required></label></div><label>طول هر خانه<select name="step">${lengths.map((n) => `<option value="${n}" ${n === 30 ? "selected" : ""}>${fa(n)} دقیقه</option>`).join("")}</select></label><button class="full">ساخت و دریافت لینک</button></form>`,
  );
  const days = new Set<string>(),
    d = $<HTMLInputElement>("#date");
  function render() {
    dirty = true;
    $("#days").innerHTML = [...days]
      .sort()
      .map(
        (s) =>
          `<button type="button" class="light" data-day="${s}">${day(s)} ×</button>`,
      )
      .join("");
    document.querySelectorAll<HTMLElement>("[data-day]").forEach(
      (b) =>
        (b.onclick = () => {
          days.delete(b.dataset.day!);
          render();
        }),
    );
  }
  $("#add").onclick = () => {
    if (!d.value || !d.reportValidity()) return toast("یک تاریخ انتخاب کن");
    if (days.size >= 14) return toast("حداکثر ۱۴ روز");
    days.add(d.value);
    d.value = "";
    render();
  };
  const form = $<HTMLFormElement>("form");
  form.oninput = () => (dirty = true);
  form.onsubmit = (e) => {
    e.preventDefault();
    if (d.value) $("#add").click();
    if (!days.size || d.value) return toast("روزهای پیشنهادی را بررسی کن");
    const f = new FormData(form);
    const minutes = (k: string) => {
      const [h, m] = String(f.get(k)).split(":").map(Number);
      return h * 60 + m;
    };
    const plan = {
      title: f.get("title"),
      zone: f.get("zone"),
      start: minutes("start"),
      end: minutes("end"),
      step: Number(f.get("step")),
      days: [...days],
    };
    void run(async () => draw(await api("create", { plan })));
  };
}
function draw(v: View) {
  const { id, days, start, step, counts, best, link } = v,
    n = days.length,
    selected = new Set(v.mine || []),
    peak = best.length ? counts[best[0]] : 0;
  const label = (i: number) =>
    `${day(days[i % n])}، ${time(start + Math.floor(i / n) * step)}`;
  page(`<h1>${esc(v.title)}</h1><p>به وقت <bdi>${v.zone}</bdi> · ${fa(step)} دقیقه‌ای · پایان ${time(v.end)}</p>
 ${link ? `<details><summary>دعوت به قرار</summary><input readonly dir="ltr" value="${esc(link)}" aria-label="لینک دعوت"><button id="copy">کپی لینک برای ایتا</button> <button class="bare" id="rotate">لغو و جایگزینی</button></details>` : ""}
 <section class="result"><button class="bare" id="refresh">تازه‌سازی ↻</button><b>${fa(v.answered)} پاسخ · ${fa(v.members - v.answered)} بی‌پاسخ</b><h2>${peak ? `${best.length > 1 ? fa(best.length) + " گزینهٔ مساوی" : "بهترین زمان"} · ${fa(peak)} نفر آزاد` : "هنوز زمان آزادی ثبت نشده"}</h2><div class="picks">${best.map((i) => `<span>${label(i)}</span>`).join("")}</div></section>
 <h2>ساعت‌های آزاد من</h2><p>عدد و رنگ، تعداد افراد آزادِ ثبت‌شده را نشان می‌دهند. کادر آبی یعنی انتخاب تو؛ ستاره یعنی بهترین زمان.</p><label class="mode"><input type="checkbox" id="drag"> انتخاب با کشیدن روی موبایل</label>
 <div class="scroll"><div id="grid" style="grid-template-columns:58px repeat(${n},minmax(68px,1fr))"><small>شروع</small>${days.map((s) => `<small>${day(s)}</small>`).join("")}${counts.map((c, i) => `${i % n ? "" : `<small>${time(start + (i / n) * step)}</small>`}<button data-i="${i}" class="heat${c ? Math.ceil((c / peak) * 4) : 0}" aria-label="${label(i)}، ${fa(c)} نفر${c && c === peak ? "، بهترین" : ""}">${c && c === peak ? "★ " : ""}${fa(c)}</button>`).join("")}</div></div>
 <footer><span id="state"></span><button class="bare" id="empty">هیچ‌وقت آزاد نیستم</button><button id="save">ذخیره پاسخ</button></footer>`);
  if (link) {
    $("#copy").onclick = async () => {
      try {
        await navigator.clipboard.writeText(link);
        toast("کپی شد؛ در گروه ایتا بفرست");
      } catch {
        $<HTMLInputElement>("details input").select();
        toast("لینک را دستی کپی کن");
      }
    };
    $("#rotate").onclick = () => {
      if (
        leave() &&
        confirm("لینک قبلی باطل شود؟ اعضای فعلی دسترسی خود را حفظ می‌کنند.")
      )
        void run(async () => {
          draw(await api("rotate", { id }));
          $<HTMLDetailsElement>("details").open = true;
        });
    };
  }
  $("#refresh").onclick = () => {
    if (leave()) void run(async () => draw(await api("view", { id })));
  };
  const grid = $("#grid"),
    buttons = [...grid.querySelectorAll<HTMLButtonElement>("button")],
    mode = $<HTMLInputElement>("#drag");
  mode.onchange = () => grid.classList.toggle("drag", mode.checked);
  function paint() {
    buttons.forEach((b, i) =>
      b.setAttribute("aria-pressed", String(selected.has(i))),
    );
    $("#state").textContent =
      !dirty && v.mine === null
        ? "هنوز پاسخ ندادی"
        : (selected.size ? fa(selected.size) + " انتخاب" : "بدون وقت آزاد") +
          (dirty ? " · ذخیره نشده" : " · ثبت شد");
  }
  function set(i: number, on: boolean) {
    if (on) selected.add(i);
    else selected.delete(i);
    dirty = true;
    paint();
  }
  let pointer = -1,
    add = false,
    last = -1;
  buttons.forEach((b, i) => {
    b.onclick = (e) => {
      if (e.detail === 0 || (!mode.checked && touch)) set(i, !selected.has(i));
    };
    b.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      touch = e.pointerType === "touch";
      if (touch && !mode.checked) return;
      e.preventDefault();
      pointer = e.pointerId;
      grid.setPointerCapture(pointer);
      last = i;
      add = !selected.has(i);
      set(i, add);
    };
  });
  let touch = false;
  function dragTo(e: PointerEvent) {
    if (e.pointerId !== pointer) return;
    const cell = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest<HTMLElement>("[data-i]");
    if (!cell) return;
    const i = Number(cell.dataset.i);
    if (i === last) return;
    // Fast swipes may skip intermediate cells in a row or column.
    const stride =
      i % n === last % n
        ? n
        : Math.floor(i / n) === Math.floor(last / n)
          ? 1
          : Math.abs(i - last);
    const delta = Math.sign(i - last) * stride;
    while (last !== i) {
      last += delta;
      if (add) selected.add(last);
      else selected.delete(last);
    }
    dirty = true;
    paint();
  }
  grid.onpointermove = dragTo;
  grid.onpointerup = dragTo;
  grid.onlostpointercapture = () => (pointer = -1);
  $("#empty").onclick = () => {
    selected.clear();
    dirty = true;
    paint();
  };
  $("#save").onclick = () => {
    if (!selected.size && !confirm("پاسخ «هیچ ساعتی آزاد نیستم» ثبت شود؟"))
      return;
    void run(async () => {
      draw(await api("save", { id, slots: [...selected] }));
      toast("پاسخت ذخیره شد");
    });
  };
  paint();
}
void run(() => home(true));
