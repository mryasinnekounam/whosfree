import { build } from "esbuild";
import { rmSync, copyFileSync } from "node:fs";
rmSync("dist", { recursive: true, force: true });
for (const [file, platform] of [
  ["main", "node"],
  ["client", "browser"],
])
  await build({
    entryPoints: [file + ".ts"],
    bundle: true,
    platform,
    format: platform === "node" ? "esm" : "iife",
    target: platform === "node" ? "node24" : "es2020",
    outfile: `dist/${file}.js`,
  });
copyFileSync("style.css", "dist/style.css");
const font = "node_modules/@fontsource/vazirmatn/";
copyFileSync(
  font + "files/vazirmatn-arabic-400-normal.woff2",
  "dist/font.woff2",
);
copyFileSync(font + "LICENSE", "dist/font-license.txt");
