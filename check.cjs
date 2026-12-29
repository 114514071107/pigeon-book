const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const fs = require("node:fs");
async function check(url) {
  const browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 375, height: 720 } });
  page.setDefaultTimeout(4000);
  page.on("pageerror", (e) => console.error(e));
  page.on("dialog", (d) => d.accept());

  const seed = "TEST" + Date.now();
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const choose = (k, v) =>
    page.locator("dialog [name=" + k + "]").selectOption({ label: v });
  const fill = (k, v) => page.locator("dialog [name=" + k + "]").fill(v);
  const save = async () => {
    await click("保存");
    await page.locator("dialog").waitFor({ state: "detached" });
  };
  const bird = (n) =>
    page
      .locator("button.row")
      .filter({ hasText: seed + n })
      .click();
  const create = async (n) => {
    await click("添加信鸽");
    await choose("category", "留种");
    await fill("name", seed + n);
    await page.getByText("此鸽无环号").click();
    await save();
  };
  try {
    await page.goto(url + "/");
    await page.locator(".workspace-nav").waitFor();
    assert.equal(await page.locator(".workspace-nav button").count(), 3);
    await click("足环管理");
    await page.locator(".inventory").waitFor();
    await click("生成足环号");
    await page.getByText("请填写足环地区码").waitFor();
    await page.getByLabel("足环地区码").fill("1");
    await page.getByText("请输入 2 位地区码").waitFor();
    assert.equal(await page.evaluate(() => window.goBack()), true);
    await click("添加信鸽");
    for (const width of [320, 380, 381, 412]) {
      await page.setViewportSize({ width, height: 480 });
      assert.ok(
        await page.locator("dialog[open]").evaluate((dialog) => {
          const date = dialog.querySelector('[name="born"]');
          return (
            dialog.scrollWidth <= dialog.clientWidth &&
            date.clientWidth >= 200 &&
            date.scrollWidth <= date.clientWidth
          );
        }),
        "narrow form " + width,
      );
    }
    await click("保存");
    await page.getByText("请选择类别").waitFor();
    assert.equal(
      await page.evaluate(() => document.activeElement.name),
      "category",
    );
    await choose("category", "留种");
    await page.getByText("请填写年份").waitFor();
    await page.getByText("此鸽无环号").click();
    assert.equal(await page.locator(".field-issue").count(), 0);
    await click("取消");
    await page.setViewportSize({ width: 375, height: 720 });
    await create("A");
    await click("返回");
    await page.locator(".loft-stats summary").click();
    await page.locator(".loft-stats dl").waitFor();
    await page.locator(".loft-stats summary").click();
    await create("B");
    await click("修改信息");
    await page.getByText("此鸽无环号").click();
    const serial = seed.slice(-9);
    for (const [k, v] of Object.entries({
      年份: "2026",
      地区码: "01",
      流水号: serial,
    }))
      await page.getByLabel(k, { exact: true }).fill(v);
    await fill("extra", seed + "X");
    await fill("loft", seed + "棚");
    await fill("born", "2023-01-01");
    await page
      .locator("[type=file]")
      .first()
      .setInputFiles({
        name: "test.svg",
        mimeType: "image/svg+xml",
        buffer: Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"><rect width="80" height="60" fill="teal"/></svg>',
        ),
      });
    await page.locator(".slots img").waitFor();
    await save();
    await page.locator(".cover img").waitFor();
    await page.locator(".info .state").click();
    await choose("status", "外借");
    await save();
    await click("返回");
    await click("添加信鸽");
    await choose("category", "普赛");
    await click("切换完整环号输入");
    await fill("ring", "202601" + serial);
    await click("保存");
    await page.getByRole("alert").waitFor();
    await click("取消");
    await page.locator("[type=search]").fill(seed + "X");
    await click("筛选");
    for (const [k, v] of Object.entries({
      类别: "留种",
      状态: "外借",
      所在鸽舍: seed + "棚",
    }))
      await page
        .locator("select[aria-label=" + k + "]")
        .selectOption({ label: v });
    assert.equal(await page.locator("button.row").count(), 1);
    await bird("B");
    await click("血统");
    const tree = page.locator(".tree button");
    assert.equal(await tree.count(), 14);
    await tree.first().click();
    const a = await page
      .locator("[name=link] option")
      .filter({ hasText: seed + "A" })
      .getAttribute("value");
    await page.selectOption("[name=link]", a);
    await save();
    await tree.nth(1).click();
    await page.selectOption("[name=link]", a);
    await click("保存");
    await page.getByRole("alert").waitFor();
    await click("取消");
    const [dl] = await Promise.all([
      page.waitForEvent("download"),
      click("生成血统书"),
    ]);
    assert.equal(
      fs
        .readFileSync(await dl.path())
        .subarray(0, 4)
        .toString(),
      "%PDF",
    );
    for (const type of ["作育", "训赛"]) {
      await click(type);
      await click("添加" + type);
      if (type === "训赛") {
        await fill("km", "120");
        await fill("time", "01:30:00");
        await page.getByText(/1333.33 米/).waitFor();
      } else {
        await page.selectOption("[name=mateId]", a);
        await page.getByText(/直系血缘/).waitFor();
        await page.locator(".pair-report b").getByText("25.00%").waitFor();
        await page.selectOption("[name=mateId]", "");
      }
      await fill("notes", seed + type);
      await save();
      await page.locator(".entry").click();
      await fill("notes", seed + type + "改");
      await save();
    }
    await click("作育");
    await click("＋ 登记幼鸽");
    await choose("category", "公棚");
    await fill("name", seed + "C");
    await save();
    await click("查看作育记录");
    await page
      .locator("dialog")
      .getByText(seed + "作育改")
      .waitFor();
    await page.locator("dialog").getByText("返回").click();
    await click("幼鸽状态");
    await page.getByText("丢失", { exact: true }).click();
    await save();
    await page.reload();
    await click("作育管理");
    await page
      .locator(".brood")
      .filter({ hasText: seed + "C" })
      .waitFor();
    await page.getByLabel("搜索作育记录").fill(seed + "C");
    await page.getByLabel("子代登记情况").selectOption("linked");
    await click("编辑作育");
    await click("删除");
    await page.getByText(/请先在子代档案中/).waitFor();
    await click("取消");
    await page.getByLabel("搜索作育记录").fill("");
    await page.getByLabel("子代登记情况").selectOption("pending");
    await click("添加作育");
    await page.selectOption("[name=ownerId]", a);
    await fill("notes", "全棚登记");
    await save();
    await page.getByText("全棚登记").waitFor();
    await click("编辑作育");
    await fill("notes", "全棚修订");
    await save();
    await page.getByText("全棚修订").waitFor();
    await click("编辑作育");
    await click("删除");
    await page.locator(".confirmation").waitFor();
    await page.keyboard.press("Escape");
    await page.locator(".confirmation").waitFor({ state: "detached" });
    await click("删除");
    await click("确认删除");
    await page.getByText("没有匹配的作育记录").waitFor();
    await click("清除筛选");
    await click("登记幼鸽");
    assert.ok(await page.locator("[name=origin]").inputValue());
    await click("取消");
    await page.setViewportSize({ width: 320, height: 720 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.setViewportSize({ width: 375, height: 720 });
    await click("信鸽档案");
    console.log(
      "PASS: breeding management search, create, edit, delete, linked child and protection",
    );
    await click("筛选");
    await page.getByLabel("阶段").selectOption({ label: "幼鸽" });
    await click("导出数据");
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      click("JSON 完整备份"),
    ]);
    assert.match(file.suggestedFilename(), /^Guiyu-.*\.json$/);
    const backup = JSON.parse(fs.readFileSync(await file.path(), "utf8"));
    const snapshot = await (
      await page.request.get(url + "/api/archive")
    ).json();
    assert.equal(backup.formatVersion, 1);
    assert.equal(backup.rev, snapshot.rev);
    assert.deepEqual(backup.rows, snapshot.rows);
    const second = backup.rows.find((x) => x.name === seed + "B");
    const key = second.id + "/0";
    assert.match(backup.images[key], /^data:image\/jpeg;base64,/);
    assert.equal(
      backup.images[key],
      await (await page.request.get(url + "/api/photo/" + key)).json(),
    );
    console.log("PASS: full JSON export with a stage filter, events and photo");
    await bird("C");
    await page.locator(".info .state").filter({ hasText: "丢失" }).waitFor();
    await click("幼鸽状态");
    await page.getByText("成长为成鸽", { exact: true }).click();
    await save();
    await page.getByText("成鸽", { exact: true }).waitFor();
    await click("查看作育记录");
    await page
      .locator("dialog")
      .getByText(seed + "作育改")
      .waitFor();
    await page.locator("dialog").getByText("返回").click();
    await click("删除档案");
    await click("确认删除");
    await page.getByRole("heading", { name: /我的信鸽/ }).waitFor();
    await page.reload();
    await bird("B");
    await page.locator(".cover img").waitFor();
    for (const type of ["作育", "训赛"]) {
      await click(type);
      await page.getByText(seed + type + "改", { exact: false }).waitFor();
      await page.locator(".entry").click();
      await click("删除");
      await click("确认删除");
      await page.locator(".entry").waitFor({ state: "detached" });
    }
    await click("血统");
    assert.ok((await tree.first().textContent()).includes(seed + "A"));
    await click("返回");
    await bird("A");
    await click("作育");
    assert.equal(await page.locator(".entry").count(), 0);
    await click("血统");
    await tree.first().click();
    await page.selectOption(
      "[name=link]",
      await page
        .locator("[name=link] option")
        .filter({ hasText: seed + "B" })
        .getAttribute("value"),
    );
    await click("保存");
    await page.getByRole("alert").waitFor();
    await click("取消");
    await click("基本信息");
    await click("删除档案");
    await page.getByRole("alert").waitFor();
    await click("返回");
    await bird("B");
    await click("删除档案");
    await click("确认删除");
    await bird("A");
    await click("删除档案");
    await click("确认删除");
    await page.getByRole("heading", { name: /我的信鸽/ }).waitFor();
    const restore = async (data) => {
      await click("导入恢复");
      await page.locator(".restore input").setInputFiles({
        name: "Guiyu.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(data)),
      });
    };
    const snapshotNow = async () =>
      (await page.request.get(url + "/api/archive")).json();
    const before = await snapshotNow();
    for (const invalid of [
      { ...backup, formatVersion: 999 },
      { ...backup, images: {} },
      { ...backup, rows: [], images: {} },
      {
        ...backup,
        rows: backup.rows.map((x) =>
          x.id === second.id ? { ...x, f: x.id } : x,
        ),
      },
      {
        ...backup,
        rows: [...backup.rows, { ...second, id: second.id + 500000 }],
      },
    ]) {
      await restore(invalid);
      await page.getByRole("alert").waitFor();
      await click("取消");
      assert.deepEqual(await snapshotNow(), before);
    }
    await restore(backup);
    await page.getByText("确认替换").waitFor();
    await click("取消");
    assert.deepEqual(await snapshotNow(), before);
    await restore(backup);
    await click("确认替换");
    await page.getByText(/^已恢复 /).waitFor();
    await page.reload();
    await page.locator(".import-json").waitFor();
    assert.deepEqual((await snapshotNow()).rows, backup.rows);
    assert.equal(
      await (await page.request.get(url + "/api/photo/" + key)).json(),
      backup.images[key],
    );
    await click("导入恢复");
    await click("撤销上次恢复");
    await click("确认撤销");
    await page.getByText("已撤销恢复").waitFor();
    await page.locator(".import-json").waitFor();
    assert.deepEqual((await snapshotNow()).rows, before.rows);
    assert.equal(
      await (await page.request.get(url + "/api/photo/" + key)).json(),
      "",
    );
    await page.locator(".safety").click();
    await click("检查数据库");
    await page.getByText("数据库检查通过").waitFor();
    await page.getByText(/本机副本 · [1-9]/).waitFor();
    const recoverRow = (n) =>
      page
        .locator(".safety-panel section")
        .filter({ hasText: seed + n })
        .getByText("找回");
    await recoverRow("C").click();
    await page.getByText(/原作育记录不存在/).waitFor();
    await recoverRow("A").click();
    await page.getByText(/^已找回/).waitFor();
    await page.locator(".safety").click();
    await recoverRow("B").click();
    await page.locator(".safety-panel").waitFor({ state: "detached" });
    await bird("B");
    await page.locator(".cover img").waitFor();
    await click("删除档案");
    await click("确认删除");
    await bird("A");
    await click("删除档案");
    await click("确认删除");
    await page.locator(".safety").waitFor();
    console.log(
      "PASS: daily backup, DB check, recovered linked birds and photo",
    );
    console.log(
      "PASS: rejected invalid backups, cancel, restore all rows/photos, undo after reload",
    );
    const csvImport = async (text) => {
      await click("导入恢复");
      await click("CSV 批量导入");
      await page.locator(".exchange input").setInputFiles({
        name: "birds.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(text),
      });
    };
    const header = "标准环,昵称,类别,简介\r\n";
    const testRow = seed + '-007,青云,留种,"一行,\n二行"\r\n';
    await csvImport(header + testRow + "000,试验,无效,\r\n");
    await page.getByRole("alert").waitFor();
    assert.equal(await page.getByText("确认新增").count(), 0);
    await click("取消");
    assert.deepEqual((await snapshotNow()).rows, before.rows);
    await csvImport(header + testRow + testRow);
    await page.getByText(/可新增 1 羽 · 重复 1 条/).waitFor();
    await click("确认新增");
    await page.getByText(/^已新增/).waitFor();
    await click("导出数据");
    const [sheet] = await Promise.all([
      page.waitForEvent("download"),
      click("CSV 基本档案"),
    ]);
    assert.match(sheet.suggestedFilename(), /\.csv$/);
    const contents = fs.readFileSync(await sheet.path(), "utf8");
    assert.ok(
      contents.startsWith("\ufeff") &&
        contents.includes(seed + "-007") &&
        contents.includes("一行,\n二行"),
    );
    await csvImport(contents);
    await page.getByText(/可新增 0 羽 · 重复/).waitFor();
    await click("取消");
    await page
      .locator("button.row")
      .filter({ hasText: seed + "-007" })
      .click();
    await click("删除档案");
    await click("确认删除");
    await page.locator(".safety").waitFor();
    console.log("PASS: CSV preview, cancel, append and export");
    await click("足环管理");
    await page.getByLabel("足环地区码").fill("02");
    await page.getByLabel("起始流水号").fill("00009");
    await page.getByLabel("足环数量").fill("3");
    await click("生成足环号");
    await click("确认入库");
    await page.getByText(/库存 3 枚/).waitFor();
    await click("生成足环号");
    await page.getByText(/足环已存在或已使用/).waitFor();
    await click("信鸽档案");
    await click("添加信鸽");
    await choose("category", "普赛");
    await page.getByLabel("从空闲足环选择").selectOption({ index: 1 });
    await save();
    await click("返回");
    await click("足环管理");
    await page.getByText(/空闲 2 枚/).waitFor();
    await click("训赛管理");
    await click("比赛");
    await click("添加比赛");
    await page.locator(".flight-pick input").first().check();
    await click("开始比赛");
    await page.getByText("请填写任务名称").waitFor();
    for (const [name, value] of Object.entries({
      任务名称: "春季测试赛",
      鸽棚地址: "北棚",
      放飞地: "城南",
      鸽棚坐标: "30,110",
      放飞坐标: "31,110",
    }))
      await page.getByLabel(name, { exact: true }).fill(value);
    assert.equal(await page.getByLabel("空距（公里）").inputValue(), "111.195");
    await page.locator(".flight-pick input").first().check();
    await click("开始比赛");
    await click("结束比赛");
    await page.getByText("暂无相关任务").waitFor();
    await page.reload();
    await click("训赛管理");
    await click("比赛");
    await page.getByText(/春季测试赛/).waitFor();
    await click("比赛记录");
    await page.getByText(/春季测试赛/).waitFor();
    console.log(
      "PASS: batch inventory, assignment, conflict, flight distance, finish and reload",
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    console.log(
      "PASS: rings, photos, state, filters, ancestry, PDF, events, reload and protected deletion",
    );
  } catch (e) {
    await page.screenshot({ path: "failed.png" });
    throw e;
  } finally {
    await browser.close();
  }
}
require("./src/isolated.cjs")
  .run(check)
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
