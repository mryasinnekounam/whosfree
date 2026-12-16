import { createHmac, timingSafeEqual } from "node:crypto";
export type Identity = {
  id: string;
  name: string;
  canWrite: boolean;
  invite?: string;
};
export function verify(raw: string, token: string): Identity | null {
  if (!token || !raw) return null;
  const params = new URLSearchParams(raw),
    hash = params.get("hash");
  if (
    !hash ||
    !/^[0-9a-f]{64}$/.test(hash) ||
    new Set(params.keys()).size !== params.size
  )
    return null;
  params.delete("hash");
  params.sort();
  const lines = [];
  for (const [k, v] of params) {
    if (!/^\w+$/.test(k) || /[\n\r]/.test(v)) return null;
    lines.push(`${k}=${v}`);
  }
  const key = createHmac("sha256", "WebAppData").update(token).digest();
  const mac = createHmac("sha256", key).update(lines.join("\n")).digest();
  if (!timingSafeEqual(mac, Buffer.from(hash, "hex"))) return null;
  const date = Number(params.get("auth_date")),
    age = Date.now() / 1000 - date;
  if (!Number.isSafeInteger(date) || age > 3600 || age < -30) return null;
  try {
    const u = JSON.parse(params.get("user") || "");
    if (
      !Number.isSafeInteger(u.id) ||
      u.id <= 0 ||
      typeof u.first_name !== "string"
    )
      return null;
    return {
      id: String(u.id),
      name: u.first_name.slice(0, 60),
      canWrite: u.allows_write_to_pm === true,
      invite: params.get("start_param") || undefined,
    };
  } catch {
    return null;
  }
}
export async function sendWelcome(id: string, token: string) {
  const r = await fetch("https://eitaayar.ir/api/app/sendMessage", {
    method: "POST",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      token,
      chat_id: Number(id),
      text: "به «کی وقت داره؟» خوش آمدید! یک قرار بسازید یا با لینک دعوت، ساعت‌های آزاد خود را انتخاب کنید.",
    }),
    signal: AbortSignal.timeout(6000),
  });
  const body = (await r.json()) as { ok: boolean; result: string };
  return r.ok && body.ok === true && body.result === "success";
}
