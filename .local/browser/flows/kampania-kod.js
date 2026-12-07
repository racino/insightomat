async (page) => {
  const tokenResponse = await fetch("http://127.0.0.1:3999/cookie");
  const sessionToken = (await tokenResponse.text()).trim();
  const surveyId = "6b0d2997e94b6588dea4eb03";
  const origin = "http://127.0.0.1:3000";
  page.setDefaultTimeout(20000);
  await page.context().addCookies([{
    name: "ankiety_session",
    value: sessionToken,
    url: origin,
    httpOnly: true,
    sameSite: "Lax",
  }]);
  await page.goto(`${origin}/surveys/${surveyId}/collect`);
  await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((node) => node.remove()));
  await page.getByRole("button", { name: "Email" }).click();
  await page.getByRole("button", { name: "Add campaign" }).click();
  await page.waitForURL(/campaign=/);
  await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((node) => node.remove()));
  const email = `kampania-kod-${Date.now()}@example.com`;
  await page.getByLabel("Recipients, one address per line").fill(email);
  await page.getByRole("button", { name: "Add addresses" }).click();
  await page.getByText(email).waitFor();
  await page.getByRole("button", { name: "Continue" }).last().click();
  await page.getByLabel("Invitation code").selectOption("once");
  await page.getByRole("button", { name: "Continue" }).last().click();
  const id = new URL(page.url()).searchParams.get("campaign");
  const list = await page.evaluate(async ({ surveyId, id }) => {
    const response = await fetch(`/api/surveys/${surveyId}/collectors/${id}/recipients`);
    return response.json();
  }, { surveyId, id });
  const link = `${list.items[0].url}&pick=q2:8`;
  await page.goto(link);
  await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((node) => node.remove()));
  const before = await page.locator("[data-question='q2'] button").evaluateAll((buttons) => buttons.filter((button) => button.style.background && button.style.background !== "transparent").map((button) => button.textContent.trim()));
  const draft = page.waitForResponse((response) => response.url().includes("/draft"));
  await page.locator("[data-question='q2']").getByRole("button", { name: "4", exact: true }).click();
  const draftResponse = await draft;
  await page.reload();
  await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((node) => node.remove()));
  const after = await page.locator("[data-question='q2'] button").evaluateAll((buttons) => buttons.filter((button) => button.style.background && button.style.background !== "transparent").map((button) => button.textContent.trim()));
  await page.context().clearCookies();
  await page.goto(link);
  const closed = (await page.locator("body").innerText()).includes("Ten kod został już użyty.");
  return { before, draftStatus: draftResponse.status(), after, closed };
}
