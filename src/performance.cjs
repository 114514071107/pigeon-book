const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");

async function run() {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 850 },
    });
    page.setDefaultTimeout(30000);
    const total = Number(process.env.BIRDS || 2000);
    const rows = Array.from({ length: total }, (_, i) => ({
      id: i + 1,
      ring: "2025-22-" + String(i + 1).padStart(7, "0"),
      country: "中国",
      stage: i % 4 ? "成鸽" : "幼鸽",
      name: ["青云", "飞羽", "白露", "海燕", "墨雨", "追风"][i % 6] + (i + 1),
      category: ["留种", "特比", "公棚", "普赛"][i % 4],
      status: i % 7 ? "存棚" : "外借",
      loft: i % 2 ? "南棚" : "北棚",
      color: i % 2 ? "灰" : "白",
      sex: i % 3 ? "雄" : "雌",
      f: i > 2 ? Math.floor(i / 2) : null,
    }));
    await page.route("http://localhost/**", (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/protection")
        return route.fulfill({ json: { files: [] } });
      if (path === "/api/archive") {
        const cursor = Number(new URL(route.request().url()).search.slice(1));
        return route.fulfill({
          json: { rows: rows.slice(cursor, cursor + 256), rev: 1 },
        });
      }
      return route.fulfill({
        path: path === "/" ? "index.html" : "dist" + path,
      });
    });
    const client = await page.context().newCDPSession(page);
    await client.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    const t = Date.now();
    await page.goto("http://localhost/");
    await page
      .locator(total ? "button.row" : "aside")
      .first()
      .waitFor();
    const initial = Date.now() - t;
    const count = await page.locator("button.row").count();
    const snap = async (suffix) => {
      if (process.env.SHOTS) await page.waitForTimeout(300);
      if (process.env.SHOTS)
        await page.screenshot({
          path: ".scratch/" + process.env.SHOTS + suffix + ".png",
        });
    };
    await snap("desk");
    if (!total) return;
    const input = page.locator("input[type=search]");
    const times = [];
    for (let i = total; i > total - 3; i--) {
      const start = Date.now();
      await input.fill("202522" + String(i).padStart(7, "0"));
      await page.waitForFunction(
        (i) =>
          document.querySelectorAll("button.row").length === 1 &&
          document
            .querySelector("button.row")
            .innerText.includes(String(i).padStart(7, "0")),
        i,
      );
      times.push(Date.now() - start);
      await input.fill("");
      await page.waitForFunction(
        () => document.querySelectorAll("button.row").length > 1,
      );
    }
    console.log({ total, initial, count, times });
    await page.setViewportSize({ width: 375, height: 740 });
    await snap("mobile");
    await page.locator("button.row").first().click();
    await page.locator(".info").waitFor();
    await snap("detail");
    await page.getByText("修改信息").click();
    await snap("edit");
    if (total > 30) {
      assert.equal(count, 30);
      await page.getByText("取消", { exact: true }).click();
      await page.getByText("返回", { exact: true }).click();
      await page.getByLabel("下一页").click();
      const first = await page.locator("button.row").first().innerText();
      await page.evaluate(() => window.scrollTo(0, 480));
      await page.locator("button.row").nth(7).click();
      await page.getByText("返回", { exact: true }).click();
      assert.equal(await page.locator("button.row").first().innerText(), first);
      assert.equal(await page.evaluate(() => window.scrollY), 480);
      await page.getByRole("searchbox").fill("2025220000001");
      await page.waitForFunction(() =>
        Array.from(document.querySelectorAll("button.row")).some((row) =>
          row.innerText.includes("0000001"),
        ),
      );
      await page.getByRole("searchbox").fill("");
      await page.waitForFunction(
        () => document.querySelectorAll("button.row").length === 30,
      );
      await page.getByRole("button", { name: "筛选" }).click();
      await snap("filters");

      for (const width of [320, 375, 768, 1280]) {
        await page.setViewportSize({ width, height: 740 });
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      }
    }
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
