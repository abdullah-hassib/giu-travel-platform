// Controlled production rewrite test. No real backend, database or private env is loaded.
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";

for (const file of [".env", ".env.local", ".env.production", ".env.production.local"]) {
  if (existsSync(file)) throw new Error("Move private frontend env files out of this test checkout before controlled proxy tests.");
}
const env = { ...process.env, API_PROXY_ORIGIN: "http://127.0.0.1:4310", NEXT_TELEMETRY_DISABLED: "1", NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_test_controlledH3" };
let child;
process.on("SIGTERM", () => child?.kill());
process.on("SIGINT", () => child?.kill());
function next(args) {
  return new Promise((resolve, reject) => {
    child = spawn(process.execPath, ["node_modules/next/dist/bin/next", ...args], { env, stdio: "inherit", windowsHide: true });
    child.on("error", reject);
    child.on("exit", (code) => code === 0 ? resolve() : reject(new Error(`Controlled Next process exited ${code}.`)));
  });
}
await next(["build"]);
await next(["start", "--hostname", "localhost", "--port", "3101"]);
