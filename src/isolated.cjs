const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { createInterface } = require("node:readline");
async function serve(dir, test) {
  const child = spawn(
    "java",
    [
      "--enable-native-access=ALL-UNNAMED",
      "-cp",
      path.resolve("portable") +
        path.delimiter +
        path.resolve("portable/lib/*"),
      "Server",
    ],
    {
      cwd: dir,
      env: { ...process.env, PORT: "0" },
      stdio: ["ignore", "pipe", "inherit"],
      windowsHide: true,
    },
  );
  const exit = once(child, "exit");
  const timer = setTimeout(() => child.kill(), 30000);
  try {
    for await (const line of createInterface({ input: child.stdout })) {
      if (!/^http:\/\/127\.0\.0\.1:\d+\/[a-f0-9-]+\/$/.test(line)) continue;
      clearTimeout(timer);
      return await test(line.slice(0, -1), dir);
    }
    throw Error("Test server failed to start");
  } finally {
    clearTimeout(timer);
    child.kill();
    await exit;
  }
}
async function run(test, prepare, restart) {
  const dir = fs.mkdtempSync(
    path.join(require("node:os").tmpdir(), "guiyu-test-"),
  );
  try {
    for (const item of ["index.html", "dist"])
      fs.cpSync(item, path.join(dir, item), { recursive: true });
    if (prepare) await prepare(dir);
    await serve(dir, test);
    if (restart) await serve(dir, restart);
  } finally {
    fs.rmSync(dir, {
      recursive: true,
      force: true,
      maxRetries: 6,
      retryDelay: 200,
    });
  }
}
module.exports = { run, serve };
