import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";
import postcss from "postcss";
import tailwindcss from "@tailwindcss/postcss";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = __dirname;
const publicDir = path.join(repoRoot, "public");
const distDir = path.join(repoRoot, "dist");
const assetsDir = path.join(distDir, "assets");
const isRelease = process.argv.includes("--release");

/**
 * URL パターンが開発用ローカルホスト（localhost / 127.0.0.1）かどうかを判定する
 * @param pattern manifest.json のオリジンパターン
 * @returns ローカルホスト用の場合は true
 */
function isLocalhostOriginPattern(pattern) {
  return (
    pattern === "http://localhost/*" ||
    pattern === "https://localhost/*" ||
    pattern === "http://127.0.0.1/*" ||
    pattern === "https://127.0.0.1/*"
  );
}

/**
 * public/ 配下の静的アセット（HTML・アイコン）および manifest.json を dist/ へ出力する
 * --release 指定時は manifest.json から localhost / 127.0.0.1 の許可を自動除外する
 */
async function copyPublicAssets() {
  await fs.mkdir(distDir, { recursive: true });
  await fs.cp(path.join(publicDir, "icons"), path.join(distDir, "icons"), { recursive: true });
  await fs.copyFile(path.join(publicDir, "options.html"), path.join(distDir, "options.html"));
  await fs.copyFile(path.join(publicDir, "popup.html"), path.join(distDir, "popup.html"));

  const manifestRaw = await fs.readFile(path.join(publicDir, "manifest.json"), "utf-8");
  const manifest = JSON.parse(manifestRaw);

  if (isRelease) {
    if (Array.isArray(manifest.host_permissions)) {
      manifest.host_permissions = manifest.host_permissions.filter(
        (origin) => !isLocalhostOriginPattern(origin)
      );
    }
    if (Array.isArray(manifest.content_scripts)) {
      manifest.content_scripts = manifest.content_scripts.map((cs) => ({
        ...cs,
        matches: Array.isArray(cs.matches)
          ? cs.matches.filter((origin) => !isLocalhostOriginPattern(origin))
          : cs.matches,
      }));
    }
  }

  await fs.writeFile(
    path.join(distDir, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf-8"
  );
}

/**
 * Tailwind CSS v4 + shadcn/ui のスタイルを PostCSS 経由で dist/assets/styles.css へビルドする
 */
async function buildStyles() {
  const inputPath = path.join(repoRoot, "src", "styles.css");
  const outputPath = path.join(assetsDir, "styles.css");
  const cssSource = await fs.readFile(inputPath, "utf-8");

  const result = await postcss([tailwindcss({ base: repoRoot })]).process(cssSource, {
    from: inputPath,
    to: outputPath,
  });

  await fs.writeFile(outputPath, result.css, "utf-8");
}

/**
 * 拡張機能の全スクリプトを dist/assets/ へビルドする
 */
async function buildScripts() {
  const commonOptions = {
    bundle: true,
    minify: true,
    target: "chrome120",
    tsconfig: path.join(repoRoot, "tsconfig.json"),
    define: {
      "process.env.NODE_ENV": '"production"',
      __ANITIME_ALLOW_LOCALHOST__: isRelease ? "false" : "true",
    },
    logLevel: "info",
  };

  await Promise.all([
    esbuild.build({
      ...commonOptions,
      entryPoints: [path.join(repoRoot, "src", "options-entry.tsx")],
      outfile: path.join(assetsDir, "options.js"),
      format: "esm",
      jsx: "automatic",
    }),
    esbuild.build({
      ...commonOptions,
      entryPoints: [path.join(repoRoot, "src", "popup-entry.tsx")],
      outfile: path.join(assetsDir, "popup.js"),
      format: "esm",
      jsx: "automatic",
    }),
    esbuild.build({
      ...commonOptions,
      entryPoints: [path.join(repoRoot, "src", "background.ts")],
      outfile: path.join(assetsDir, "background.js"),
      format: "esm",
    }),
    esbuild.build({
      ...commonOptions,
      entryPoints: [path.join(repoRoot, "src", "shared.ts")],
      outfile: path.join(assetsDir, "shared.js"),
      format: "esm",
    }),
    esbuild.build({
      ...commonOptions,
      entryPoints: [path.join(repoRoot, "src", "app-bridge.ts")],
      outfile: path.join(assetsDir, "app-bridge.js"),
      format: "iife",
    }),
    esbuild.build({
      ...commonOptions,
      entryPoints: [path.join(repoRoot, "src", "emwui-adapter.ts")],
      outfile: path.join(assetsDir, "emwui-adapter.js"),
      format: "iife",
    }),
  ]);
}

/**
 * ビルドエントリポイント：dist/ をクリーンビルドし、Chrome 読み込み＆配布可能な一式を生成する
 */
async function main() {
  await fs.rm(distDir, { recursive: true, force: true });
  await fs.mkdir(assetsDir, { recursive: true });
  await Promise.all([copyPublicAssets(), buildStyles(), buildScripts()]);
  console.log(
    isRelease
      ? "Release build complete: dist/ (localhost / 127.0.0.1 excluded)"
      : "Development build complete: dist/ (localhost / 127.0.0.1 enabled)"
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
