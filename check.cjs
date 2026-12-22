const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
async function check() {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(4500);
    const url = "http://127.0.0.1:8788";
    const ring = "CHECK-" + Date.now();
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    await page.goto(url);
    await click("添加信鸽");
    await page.fill("[name=ring]", ring);
    await page.fill("[name=name]", "测试鸽");
    await page.fill("[name=born]", "2023-06-01");
    await page.selectOption("[name=sex]", "雄");
    await click("保存档案");
    await page.getByText(ring).waitFor();
    await page.reload();
    await page.getByText(ring).waitFor();
    const r = await page.request.post(url + "/api/birds", {
      data: { ring: ring.toLowerCase() },
    });
    assert.equal(r.status(), 409);
    await click("雌");
    assert.equal(await page.getByText(ring).count(), 0);
    await click("雄");
    await page.setViewportSize({ width: 375, height: 720 });
    await page.fill("[type=search]", ring);
    await page.getByText(ring).click();
    await page.fill("[name=color]", "雨点");
    await page.fill("[name=father]", ring);
    await click("保存档案");
    await page.getByRole("alert").waitFor();
    await page.fill("[name=father]", "");
    await click("保存档案");
    await page
      .locator(".row")
      .filter({ hasText: ring })
      .getByText("雨点")
      .waitFor();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.getByText(ring).click();
    page.once("dialog", (d) => d.accept());
    await click("删除");
    await page.locator("dialog").waitFor({ state: "detached" });
    await page.reload();
    await page.locator("main .primary:enabled").waitFor();
    assert.equal(await page.getByText(ring).count(), 0);
    console.log(
      "CRUD, persistence, duplicate, parent, filter and mobile passed",
    );
  } finally {
    await browser.close();
  }
}
check().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

