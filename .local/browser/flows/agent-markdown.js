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
  await page.goto(`${origin}/surveys`);

  const me = await page.evaluate(async () => {
    const response = await fetch("/api/me");
    return response.json();
  });
  const content = [
    "# Wynik",
    "",
    "Mamy **12** odpowiedzi.",
    "",
    "- pierwsza",
    "- [x] gotowe",
    "",
    "Szczegóły w [analizie](/surveys/507f1f77bcf86cd799439011/results) i https://example.com/wynik.",
    "",
    "Kod `status`.",
    "",
    "```",
    "id: 12",
    "```",
    "",
    "[zło](javascript:alert(1))",
    "",
    "| Pytanie | Liczba |",
    "| --- | --- |",
    "| NPS | 12 |",
  ].join("\n");
  const previous = await page.evaluate((teamId) => localStorage.getItem(`ankiety-agent:${teamId}`), me.teamId);
  await page.evaluate(({ teamId, content: answer }) => {
    const id = "podglad-markdown";
    localStorage.setItem(`ankiety-agent:${teamId}`, JSON.stringify({
      activeId: id,
      chats: [{
        id,
        title: "Podgląd markdown",
        updatedAt: Date.now(),
        messages: [
          { role: "user", content: "# Nie formatuj", steps: [] },
          { role: "assistant", content: answer, steps: [] },
        ],
      }],
    }));
  }, { teamId: me.teamId, content });
  await page.reload();
  await page.getByRole("button", { name: "Agent AI" }).click();
  const panel = page.locator("#agent-panel");
  const heading = panel.getByRole("heading", { name: "Wynik" });
  await heading.waitFor();
  const link = panel.getByRole("link", { name: "analizie" });
  const report = {
    heading: await heading.evaluate((node) => getComputedStyle(node).fontWeight),
    strong: await panel.locator("strong", { hasText: "12" }).evaluate((node) => getComputedStyle(node).fontWeight),
    items: await panel.getByRole("listitem").allTextContents(),
    checked: await panel.getByRole("checkbox").isChecked(),
    href: await link.getAttribute("href"),
    external: await panel.getByRole("link", { name: "https://example.com/wynik" }).getAttribute("target"),
    code: await panel.locator("code", { hasText: "status" }).count(),
    fence: await panel.locator("pre", { hasText: "id: 12" }).count(),
    cell: await panel.getByRole("cell", { name: "NPS" }).count(),
    userLiteral: await panel.getByText("# Nie formatuj").count(),
    scriptLink: await panel.locator('a[href^="javascript:"]').count(),
  };
  await page.evaluate(({ teamId, previous: stored }) => {
    const key = `ankiety-agent:${teamId}`;
    if (stored == null) localStorage.removeItem(key);
    else localStorage.setItem(key, stored);
  }, { teamId: me.teamId, previous });
  return report;
}
