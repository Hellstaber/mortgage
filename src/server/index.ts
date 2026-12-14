// Local server: the API plus the static app. On Vercel, api/index.ts serves the API
// and the files in public/ are served by Vercel directly.
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { app } from "./app.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PORT = Number(process.env.PORT ?? 3000);

if (process.env.NODE_ENV !== "production") {
  // Rebuild the browser bundle whenever client code changes.
  const { spawn } = await import("node:child_process");
  spawn(process.execPath, [path.join(root, "scripts/build-client.mjs"), "--watch"], {
    cwd: root,
    stdio: "inherit",
  });
}

app.use(express.static(path.join(root, "public"), { index: "index.html" }));
app.get(/^\/(?!api\/).*/, (_req, res) => {
  res.sendFile(path.join(root, "public/index.html"));
});

app.listen(PORT, () => {
  console.log(`იპოთეკის აპი: http://localhost:${PORT}`);
});
