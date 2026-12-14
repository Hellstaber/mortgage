// Bundles the browser TypeScript (src/client) into public/app.js.
// `node scripts/build-client.mjs --watch` rebuilds on every change.
import * as esbuild from "esbuild";

const options = {
  entryPoints: ["src/client/main.ts"],
  bundle: true,
  format: "esm",
  target: "es2020",
  outfile: "public/app.js",
  sourcemap: true,
  minify: process.env.NODE_ENV === "production",
  logLevel: "info",
};

if (process.argv.includes("--watch")) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
} else {
  await esbuild.build(options);
}
