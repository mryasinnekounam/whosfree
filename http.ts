import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { Problem, type store } from "./store.ts";
import type { Identity } from "./auth.ts";
export function server(
  s: ReturnType<typeof store>,
  auth: (raw: string) => Identity | null,
  head: string,
  notify?: (id: string) => Promise<boolean>,
  host?: string,
) {
  const files = new Map(
    ["client.js", "style.css", "font.woff2"].map((f, i) => [
      "/" + f,
      {
        data: readFileSync("dist/" + f),
        mime: ["text/javascript", "text/css", "font/woff2"][i],
      },
    ]),
  );
  return createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (host && req.headers.host !== host) {
      res.writeHead(403).end();
      return;
    }
    const path = req.url?.split("?")[0] || "";
    if (req.method === "GET" && path === "/") {
      res
        .writeHead(200, { "Content-Type": "text/html;charset=utf-8" })
        .end(
          `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>کی وقت داره؟</title>${head}<link rel="stylesheet" href="/style.css"><script defer src="/client.js"></script></head><body><header><strong>کی وقت داره؟</strong><span id="user"></span></header><aside id="welcome" hidden></aside><main>در حال ورود…</main><div id="toast" role="status" hidden></div></body></html>`,
        );
      return;
    }
    const file = files.get(path);
    if (req.method === "GET" && file) {
      res.writeHead(200, { "Content-Type": file.mime }).end(file.data);
      return;
    }
    if (
      req.method !== "POST" ||
      path !== "/api" ||
      req.headers["content-type"] !== "application/json"
    ) {
      res.writeHead(404).end();
      return;
    }
    res.setHeader("Content-Type", "application/json");
    try {
      let text = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        text += chunk;
        if (text.length > 32000) throw new Problem(413, "درخواست بزرگ است");
      }
      const b = JSON.parse(text);
      const u = auth(typeof b?.raw === "string" ? b.raw : "");
      if (!u)
        throw new Problem(
          401,
          "ورود معتبر نیست. برنامک را دوباره از ایتا باز کنید.",
        );
      if (["uid", "userId", "owner", "role"].some((k) => Object.hasOwn(b, k)))
        throw new Problem(403, "هویت از کاربر دریافت نمی‌شود.");
      let result;
      switch (b.action) {
        case "home":
          result = { ...s.home(u, notify), invite: u.invite };
          break;
        case "create":
          result = s.event(u.id, s.create(u.id, b.plan || {}));
          break;
        case "join":
          result = s.event(u.id, s.join(u.id, b.invite));
          break;
        case "view":
        case "save":
        case "rotate":
          result = s.event(u.id, b.id, b.action, b.slots);
          break;
        default:
          throw new Problem(400, "درخواست نامعتبر");
      }
      res.end(JSON.stringify(result));
    } catch (e) {
      const p =
        e instanceof Problem
          ? e
          : e instanceof SyntaxError
            ? new Problem(400, "داده نامعتبر")
            : new Problem(500, "خطای سرور");
      res.writeHead(p.status).end(JSON.stringify({ error: p.message }));
    }
  });
}
