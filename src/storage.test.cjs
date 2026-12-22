const assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs");
const path = require("node:path");
const { run, serve } = require("./isolated.cjs");
const database = (dir) =>
  new DatabaseSync(path.join(dir, "data", "pigeons.db"));
const image = "data:image/jpeg;base64,/9j/2Q==";
const bird = (id) => ({
  id,
  country: "中国",
  category: "留种",
  ring: String(id),
  status: "存棚",
  ...(id === 1 ? { photos: { 0: true, 1: true } } : {}),
  ...(id === 10000 ? { f: 1 } : {}),
});
async function seed(dir) {
  fs.mkdirSync(path.join(dir, "data"));
  const db = database(dir);
  db.exec(
    "PRAGMA user_version=17; CREATE TABLE photos(keyname TEXT PRIMARY KEY,image TEXT NOT NULL); CREATE TABLE archive(id INTEGER PRIMARY KEY,doc TEXT NOT NULL); BEGIN",
  );
  const insert = db.prepare("INSERT INTO archive VALUES(?,?)");
  for (let i = 1; i <= 10000; i++) insert.run(i, JSON.stringify(bird(i)));
  db.prepare("INSERT INTO photos VALUES('1/0',?),('1/1','invalid')").run(image);
  db.exec("COMMIT");
  db.close();
  await serve(dir, async (url) => {
    const status = await (await fetch(url + "/api/protection?status")).json();
    assert.match(status.error, /回滚/);
  });
  const rolled = database(dir);
  assert.equal(
    rolled.prepare("SELECT image FROM photos WHERE keyname='1/0'").get().image,
    image,
  );
  rolled.prepare("UPDATE photos SET image=?").run(image);
  rolled.close();
  console.log("PASS: invalid legacy photo rolls back migration");
}
run(
  async (url, dir) => {
    const get = async (path) => (await fetch(url + "/api/" + path)).json();
    const post = async (path, data) =>
      fetch(url + "/api/" + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
    assert.equal(
      (await fetch(new URL(url).origin + "/api/archive")).status,
      403,
    );
    assert.equal(
      (
        await fetch(url + "/api/archive", {
          headers: { Origin: "https://example.org" },
        })
      ).status,
      403,
    );
    const db = database(dir);
    assert.equal(
      db.prepare("SELECT typeof(image) AS t FROM photos").get().t,
      "blob",
    );
    db.close();
    assert.equal((await get("export")).images["1/0"], image);
    let cursor = 0;
    while (cursor < 10000) {
      const { rows, rev } = await get("archive?" + cursor);
      assert.equal(rev, 17);
      assert.ok(rows.length > 0 && rows.length <= 256);
      for (const row of rows) assert.deepEqual(row, bird(++cursor));
    }
    assert.equal(cursor, 10000);
    let state;
    for (let n = 0; n < 100; n++) {
      state = await get("protection?status");
      if (!state.running) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.equal(state.pending, 0);
    assert.equal((await post("protection?before", {})).status, 200);
    assert.equal(
      (
        await post("archive", {
          rev: 17,
          rows: [bird(10001)],
          deleted: [],
          images: {},
        })
      ).status,
      200,
    );
    assert.equal((await get("protection?status")).pending, 1);
    const snap = fs
      .readdirSync(path.join(dir, "Backups"))
      .find((n) => n.endsWith("-csv.json"));
    const file = path.join(dir, "Backups", snap);
    assert.equal(JSON.parse(fs.readFileSync(file)).rows.length, 10000);
    fs.appendFileSync(file, "broken");
    assert.match((await get("protection?audit")).audit, /校验失败/);
    console.log(
      "PASS: session, 10000 rows, BLOB, startup backup, pending, CSV snapshot and tamper detection",
    );
  },
  seed,
  async (url) => {
    for (let n = 0; n < 120; n++) {
      const status = await (await fetch(url + "/api/protection?status")).json();
      if (!status.running && !status.pending) {
        const snapshot = status.files.find((x) => !x.endsWith("-csv.json"));
        assert.ok(snapshot);
        console.log("PASS: restart catches pending revision");
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.fail("pending backup not completed on restart");
  },
).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
