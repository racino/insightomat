async (page) => {
  const origin = "http://localhost:3000";
  const report = { pages: {} };

  async function login() {
    try {
      const response = await fetch("http://127.0.0.1:3999/cookie");
      const value = (await response.text()).trim();
      if (!value) return false;
      await page.context().addCookies([{ name: "ankiety_session", value, url: origin, httpOnly: true, sameSite: "Lax" }]);
      return true;
    } catch {
      return false;
    }
  }
  page.setDefaultTimeout(20000);

  async function open(url) {
    await page.goto(`${origin}${url}`);
    await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((node) => node.remove()));
  }

  await page.context().clearCookies();
  const pages = ["/", "/features", "/ai", "/security", "/open-source", "/deployment", "/use-cases", "/pricing", "/about", "/contact"];
  for (const url of pages) {
    await open(url);
    report.pages[url] = {
      h1: (await page.getByRole("heading", { level: 1 }).first().innerText()).trim(),
      startFree: await page.getByRole("link", { name: "Start free" }).count(),
      openApp: await page.getByRole("link", { name: "Open app" }).count(),
      customerHero: await page.getByRole("contentinfo").locator("a[href='https://www.customerhero.com']").count(),
    };
  }

  await open("/");
  await page.getByRole("navigation").getByRole("link", { name: "About us" }).first().click();
  await page.waitForURL(/\/about$/);
  report.aboutFromNav = new URL(page.url()).pathname;
  const companyLink = page.getByRole("contentinfo").locator("a[href='https://www.customerhero.com']").last();
  report.footerByline = (await page.getByRole("contentinfo").locator("p").last().innerText()).trim();
  report.companyLinkTarget = await companyLink.getAttribute("target");

  await open("/pricing");
  await page.getByRole("main").getByRole("link", { name: "Start free" }).first().click();
  await page.waitForURL(/\/register/);
  report.signupCta = new URL(page.url()).pathname;

  await page.route("https://challenges.cloudflare.com/turnstile/**", (route) => route.fulfill({
    contentType: "text/javascript",
    body: "window.turnstile={render:(box,o)=>{setTimeout(()=>o.callback('test-token'),0);return 1},remove(){},reset(){}};",
  }));
  await open("/contact?topic=single-tenant");
  report.captchaShown = await page.locator("script[src*='challenges.cloudflare.com']").count();
  report.defaultTopic = await page.getByLabel("Topic").inputValue();
  let sent = null;
  await page.route("**/api/public/contact", async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
  await page.getByLabel("Name").fill("Test Landing");
  await page.getByLabel("Work email").fill("landing@example.com");
  await page.getByLabel("Company").fill("Example");
  await page.getByLabel("Message").fill("We want to run Insightomat on our own servers.");
  await page.getByRole("button", { name: "Send message" }).click();
  await page.waitForURL(/\/contact\/thanks/);
  await page.unroute("**/api/public/contact");
  await page.unroute("https://challenges.cloudflare.com/turnstile/**");
  report.sent = sent && { topic: sent.topic, email: sent.email, website: sent.website, token: Boolean(sent.token) };
  report.thanks = (await page.getByRole("heading", { level: 1 }).innerText()).trim();

  report.validation = await page.evaluate(async () => {
    const response = await fetch("/api/public/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "", email: "x", topic: "cloud", message: "short" }),
    });
    return { status: response.status, body: await response.json() };
  });
  report.honeypot = await page.evaluate(async () => {
    const response = await fetch("/api/public/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ website: "spam", name: "Bot" }),
    });
    return response.status;
  });

  if (!(await login())) {
    report.signedIn = "skipped: cookie server on 127.0.0.1:3999 is not running";
    return report;
  }
  await open("/");
  report.signedIn = {
    openApp: await page.getByRole("link", { name: "Open app" }).count(),
    logIn: await page.getByRole("link", { name: "Log in" }).count(),
  };
  await page.getByRole("link", { name: "Open app" }).first().click();
  await page.waitForURL(/\/surveys/);
  report.openAppTarget = new URL(page.url()).pathname;

  return report;
}
