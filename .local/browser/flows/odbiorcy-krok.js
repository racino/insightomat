async (page) => {
  const tokenResponse = await fetch("http://127.0.0.1:3999/cookie");
  const sessionToken = (await tokenResponse.text()).trim();
  const origin = "http://127.0.0.1:3000";
  page.setDefaultTimeout(20000);
  await page.context().addCookies([{
    name: "ankiety_session",
    value: sessionToken,
    url: origin,
    httpOnly: true,
    sameSite: "Lax",
  }]);
  await page.goto(`${origin}/surveys/6b0d2997e94b6588dea4eb03/collect`);
  await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((node) => node.remove()));
  await page.getByRole("button", { name: "Email" }).click();
  await page.getByRole("button", { name: "Edit" }).first().click();
  await page.waitForURL(/campaign=/);
  await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((node) => node.remove()));
  const step1Test = await page.getByLabel("Test address").count();
  const searchButton = page.getByRole("button", { name: "Search" });
  const searchVisibleBefore = await searchButton.isVisible();
  const statusField = page.getByRole("combobox", { name: "Status", exact: true });
  const filtersBefore = await statusField.count();
  await searchButton.click();
  const filtersOpen = await statusField.isVisible();
  await page.getByLabel("Search", { exact: true }).fill("filtr-zostaje");
  await searchButton.click();
  const filtersAfter = await statusField.count();
  await searchButton.click();
  const kept = await page.getByLabel("Search", { exact: true }).inputValue();
  await page.getByRole("button", { name: "3. Content" }).click();
  const step3Test = await page.getByLabel("Test address").isVisible();
  const step3Send = await page.getByRole("button", { name: "Send test" }).isVisible();
  return { step1Test, searchVisibleBefore, filtersBefore, filtersOpen, filtersAfter, kept, step3Test, step3Send };
}
