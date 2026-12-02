async (page) => {
  const tokenResponse = await fetch("http://127.0.0.1:3999/cookie");
  const sessionToken = (await tokenResponse.text()).trim();
  const origin = "http://localhost:3000";
  await page.context().addCookies([{
    name: "ankiety_session",
    value: sessionToken,
    url: origin,
    httpOnly: true,
    sameSite: "Lax",
  }]);
  await page.setViewportSize({ width: 1280, height: 800 });
  page.setDefaultTimeout(20000);

  await page.goto(`${origin}/ankiety`);
  const surveyLink = page.getByRole("link", { name: /odpowiedzi/ }).first();
  await surveyLink.click();
  await page.waitForURL(/\/ankiety\/[a-f0-9]{24}$/);
  const surveyId = new URL(page.url()).pathname.split("/")[2];

  const captured = [];
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.route("**/api/agent", async (route) => {
    captured.push(route.request().postDataJSON());
    await route.fulfill({
      status: 200,
      headers: { "content-type": "application/x-ndjson; charset=utf-8" },
      body: `${JSON.stringify({ type: "reply", text: "Kontekst przyjęty." })}\n`,
    });
  });

  async function openAgent() {
    const field = page.getByLabel("Wiadomość");
    if (await field.isVisible()) return;
    await page.getByRole("button", { name: "Agent AI" }).click();
    await field.waitFor();
  }

  async function ask(text) {
    const before = captured.length;
    await openAgent();
    await page.getByLabel("Wiadomość").fill(text);
    await page.getByRole("button", { name: "Wyślij" }).click();
    const deadline = Date.now() + 10000;
    while (captured.length === before) {
      if (Date.now() > deadline) throw new Error("Brak żądania agenta");
      await page.waitForTimeout(100);
    }
  }

  await page.goto(`${origin}/ankiety/${surveyId}/wyniki/wykresy`);
  await page.getByRole("link", { name: "Wykresy" }).waitFor();
  await ask("Ile mamy odpowiedzi?");

  await page.goto(`${origin}/ankiety/${surveyId}/zbieranie?kampania=507f1f77bcf86cd799439013&widok=odbiorcy`);
  await page.getByRole("link", { name: "Zbieranie" }).waitFor();
  await ask("Pokaż odbiorców tej kampanii.");

  return {
    charts: captured[0]?.screen,
    collecting: captured[1]?.screen,
    leaked: captured.some((item) => JSON.stringify(item.messages || []).includes("Ekran w momencie")),
    hintOnScreen: await page.getByText("Ekran w momencie tej wiadomości").count(),
  };
}
