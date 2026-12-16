import { server } from "./http.ts";
import { store } from "./store.ts";
import { verify, sendWelcome } from "./auth.ts";
const { EITAA_TOKEN: token, EITAA_APP_URL: url, DB_PATH, PORT } = process.env;
if (
  !token?.trim() ||
  !url ||
  !/^https:\/\/eitaa\.com\/[\w-]+\/[\w-]+$/.test(url)
)
  throw Error("توکن و نشانی رسمی برنامک ضروری است");
process.umask(0o077);
server(
  store(DB_PATH || "events.sqlite", url),
  (raw) => verify(raw, token),
  '<script src="https://developer.eitaa.com/eitaa-web-app.js"></script>',
  (id) => sendWelcome(id, token),
).listen(Number(PORT || 3000), "127.0.0.1");
