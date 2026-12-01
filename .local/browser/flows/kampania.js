async (page) => {
  const tokenResponse = await fetch("http://127.0.0.1:3999/cookie");
  const sessionToken = (await tokenResponse.text()).trim();
  const surveyId = "6b0d2997e94b6588dea4eb03";
  const origin = "http://127.0.0.1:3000";
  const report = {};

  async function open(url) {
    await page.goto(url);
    await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((node) => node.remove()));
  }

  async function login() {
    await page.context().addCookies([{
      name: "ankiety_session",
      value: sessionToken,
      url: origin,
      httpOnly: true,
      sameSite: "Lax",
    }]);
  }

  async function addCampaign(email) {
    await open(`${origin}/ankiety/${surveyId}/zbieranie`);
    await page.getByRole("button", { name: "Email" }).click();
    await page.getByRole("button", { name: "Dodaj kampanię" }).click();
    await page.waitForURL(/kampania=/);
    await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((node) => node.remove()));
    await page.getByLabel("Odbiorcy, jeden adres w wierszu").fill(email);
    await page.getByRole("button", { name: "Dodaj adresy" }).click();
    await page.getByText(email).waitFor();
    await page.getByRole("button", { name: "Dalej" }).last().click();
    await page.getByLabel("Kod zaproszenia").waitFor();
  }

  function scores() {
    return page.locator("[data-question='q2'] button").evaluateAll((buttons) => buttons
      .filter((button) => button.style.background && button.style.background !== "transparent")
      .map((button) => button.textContent.trim()));
  }

  function score(value) {
    return page.locator("[data-question='q2']").getByRole("button", { name: value, exact: true });
  }

  await login();
  page.setDefaultTimeout(20000);

  const resumeEmail = `kampania-powrot-${Date.now()}@example.com`;
  await addCampaign(resumeEmail);
  await page.getByLabel("Kod zaproszenia").selectOption("resume");
  await page.getByLabel("Termin wysyłki").selectOption("at");
  await page.getByLabel("Data i godzina, czas polski").fill("2026-12-20T09:30");
  await page.getByRole("button", { name: "Dalej" }).last().click();
  const embed = page.getByRole("checkbox", { name: /Pierwsze pytanie/ });
  report.embedEnabled = await embed.isEnabled();
  if (report.embedEnabled) await embed.check();
  await page.getByRole("button", { name: "Dalej" }).last().click();
  report.captchaOff = await page.getByText("Captcha jest wyłączona").count();
  await page.getByRole("button", { name: "Dalej" }).last().click();
  report.resumeSummary = await page.getByText("Kod: wielorazowy").count();
  const resumeUrl = new URL(page.url());
  const resumeId = resumeUrl.searchParams.get("kampania");
  const resumeList = await page.evaluate(async ({ surveyId, resumeId }) => {
    const response = await fetch(`/api/surveys/${surveyId}/collectors/${resumeId}/recipients`);
    return response.json();
  }, { surveyId, resumeId });
  const resumeLink = `${resumeList.items[0].url}&pick=q2:9`;
  await open(resumeLink);
  report.resumePreselect = await scores();
  await score("6").click();
  await page.waitForTimeout(700);
  await page.reload();
  await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((node) => node.remove()));
  report.resumeAfterReload = await scores();
  await page.context().clearCookies();
  await open(resumeLink);
  report.resumeWithoutCookie = (await page.locator("body").innerText()).slice(0, 400);

  await login();
  const onceEmail = `kampania-raz-${Date.now()}@example.com`;
  await addCampaign(onceEmail);
  await page.getByLabel("Kod zaproszenia").selectOption("once");
  await page.getByLabel("Termin wysyłki").selectOption("now");
  await page.getByRole("button", { name: "Dalej" }).last().click();
  await page.getByRole("button", { name: "Dalej" }).last().click();
  await page.getByRole("button", { name: "Dalej" }).last().click();
  await page.getByRole("button", { name: "Zakończ i uzbrój" }).click();
  await page.getByText(/Kampania/).waitFor();
  const onceId = new URL(page.url()).searchParams.get("kampania");
  let onceList = null;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    onceList = await page.evaluate(async ({ surveyId, onceId }) => {
      const response = await fetch(`/api/surveys/${surveyId}/collectors/${onceId}/recipients`);
      return response.json();
    }, { surveyId, onceId });
    if (onceList.items?.[0]?.status && onceList.items[0].status !== "pending") break;
    await page.waitForTimeout(1000);
  }
  report.onceStatus = onceList.items?.[0]?.status || "";
  report.onceReason = onceList.items?.[0]?.rejectReason || "";
  const onceLink = `${onceList.items[0].url}&pick=q2:8`;
  await open(onceLink);
  report.oncePreselect = await scores();
  await score("4").click();
  await page.waitForTimeout(700);
  await page.reload();
  await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((node) => node.remove()));
  report.onceAfterReload = await scores();
  await page.context().clearCookies();
  await open(onceLink);
  report.onceWithoutCookie = (await page.locator("body").innerText()).slice(0, 400);
  return report;
}
