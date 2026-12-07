async (page) => {
  const tokenResponse = await fetch("http://127.0.0.1:3999/cookie");
  const sessionToken = (await tokenResponse.text()).trim();
  const origin = "http://127.0.0.1:3000";
  const prefix = "cursor-atrybut-";
  const first = `${prefix}a@example.com`;
  const second = `${prefix}b@example.com`;
  const renamed = `${prefix}c@example.com`;
  page.setDefaultTimeout(20000);
  page.on("dialog", (dialog) => dialog.accept());
  await page.context().addCookies([{
    name: "ankiety_session",
    value: sessionToken,
    url: origin,
    httpOnly: true,
    sameSite: "Lax",
  }]);

  async function openList() {
    await page.goto(`${origin}/surveys/6b0d2997e94b6588dea4eb03/collect`);
    await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((node) => node.remove()));
    await page.getByRole("button", { name: "Email" }).click();
    await page.getByRole("button", { name: "Edit" }).click();
    await page.waitForURL(/campaign=/);
    await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((node) => node.remove()));
    await page.getByRole("button", { name: "Search" }).click();
    await page.getByLabel("Search", { exact: true }).fill(prefix);
    await page.waitForTimeout(400);
  }

  await openList();
  const bulkBefore = await page.getByRole("button", { name: "Remove", exact: true }).count();
  await page.getByLabel("Recipients, one address per line").fill(`${first}\n${second}`);
  await page.getByRole("button", { name: "Add addresses" }).click();
  await page.getByRole("button", { name: first, exact: true }).waitFor();
  await page.getByRole("button", { name: second, exact: true }).waitFor();

  const seeded = await page.evaluate(async ({ prefix }) => {
    const url = new URL(location.href);
    const surveyId = location.pathname.split("/")[2];
    const collectorId = url.searchParams.get("campaign");
    const list = await fetch(`/api/surveys/${surveyId}/collectors/${collectorId}/recipients?q=${encodeURIComponent(prefix)}&limit=10`).then((response) => response.json());
    const opis = "Opis lokalizacji który nie mieści się w krótkiej kolumnie i musi zostać ucięty do jednej linii";
    const saved = [];
    for (const item of list.items || []) {
      const response = await fetch(`/api/surveys/${surveyId}/collectors/${collectorId}/recipients/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attributes: { miasto: "Kraków", opis } }),
      });
      saved.push({ email: item.email, status: response.status });
    }
    return saved;
  }, { prefix });

  await openList();
  const line = page.getByRole("button", { name: /miasto: Kraków/ }).first();
  await line.waitFor();
  const metrics = await line.evaluate((node) => ({
    overflow: node.scrollWidth > node.clientWidth + 1,
    oneLine: node.getClientRects().length === 1,
  }));
  const detailBefore = await page.getByRole("button", { name: "Kraków", exact: true }).count();
  await line.hover();
  await page.waitForTimeout(2100);
  const afterHover = await page.getByRole("button", { name: "Kraków", exact: true }).isVisible();
  await page.getByRole("columnheader", { name: "Status" }).hover();
  await page.waitForTimeout(200);
  const afterLeave = await page.getByRole("button", { name: "Kraków", exact: true }).count();
  await line.click();
  await page.getByRole("button", { name: "Kraków", exact: true }).waitFor({ timeout: 800 });
  await page.getByRole("button", { name: "Kraków", exact: true }).click();
  const city = page.getByRole("textbox", { name: "miasto" });
  await city.fill("Gdańsk");
  await city.press("Enter");
  await page.getByRole("button", { name: "Gdańsk", exact: true }).waitFor();

  await page.getByRole("button", { name: first, exact: true }).click();
  const email = page.getByRole("textbox", { name: "Email" });
  await email.fill(renamed);
  await email.press("Enter");
  await page.getByRole("button", { name: renamed, exact: true }).waitFor();

  await page.getByRole("checkbox", { name: `Select ${second}` }).check();
  const bulkOne = await page.getByRole("button", { name: "Remove", exact: true }).isVisible();
  await page.getByRole("checkbox", { name: `Select ${renamed}` }).check();
  await page.getByRole("button", { name: `Remove ${second} from this list?` }).click();
  await page.getByRole("button", { name: second, exact: true }).waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("button", { name: renamed, exact: true }).waitFor({ state: "detached" });
  const trashLeft = await page.getByRole("button", { name: /Remove cursor-atrybut-/ }).count();
  const bulkAfter = await page.getByRole("button", { name: "Remove", exact: true }).count();

  return { bulkBefore, seeded, metrics, detailBefore, afterHover, afterLeave, bulkOne, trashLeft, bulkAfter };
}
