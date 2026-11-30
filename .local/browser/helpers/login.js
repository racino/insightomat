const fs = require("fs");
const path = require("path");

const statePath = path.join(process.cwd(), ".local/browser/.auth/state.json");

function appUrl() {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

function onLogin(url) {
  return new URL(url).pathname.startsWith("/logowanie");
}

async function restoreSession(page) {
  if (!fs.existsSync(statePath)) return false;
  let state;
  try {
    state = JSON.parse(fs.readFileSync(statePath, "utf8"));
  } catch {
    return false;
  }
  if (!state.cookies?.length) return false;
  await page.context().addCookies(state.cookies);
  await page.goto(`${appUrl()}/`);
  return !onLogin(page.url());
}

async function loginWithForm(page) {
  const email = process.env.BROWSER_EMAIL;
  const password = process.env.BROWSER_PASSWORD;
  if (!email || !password) {
    throw new Error("Ustaw BROWSER_EMAIL i BROWSER_PASSWORD");
  }
  await page.goto(`${appUrl()}/logowanie`);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Hasło").fill(password);
  await page.getByRole("button", { name: "Zaloguj się" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/logowanie"));
  await fs.promises.mkdir(path.dirname(statePath), { recursive: true });
  await page.context().storageState({ path: statePath });
}

async function ensureLogin(page) {
  if (await restoreSession(page)) return;
  await loginWithForm(page);
}

module.exports = { ensureLogin };
