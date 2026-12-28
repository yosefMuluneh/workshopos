import assert from 'node:assert/strict';
import { existsSync, realpathSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { createRequire } from 'node:module';

function loadPackage(name) {
  for (const directory of process.env.PATH.split(delimiter)) {
    const binary = join(directory, process.platform === 'win32' ? 'playwright.cmd' : 'playwright');
    if (!existsSync(binary)) continue;
    const packageDirectory = dirname(realpathSync(binary));
    try {
      return createRequire(join(packageDirectory, 'package.json'))(name);
    } catch {
      // Continue until the pnpm dlx-provided package is found.
    }
  }
  throw new Error(`Package ${name} was not found. Run this script through pnpm dlx with its package.`);
}

const { chromium } = loadPackage('playwright');
const axeModule = loadPackage('@axe-core/playwright');
const AxeBuilder = axeModule.default ?? axeModule;
const baseUrl = process.env.WEB_BASE_URL ?? 'http://127.0.0.1:3000';
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const failures = [];
const pageErrors = [];

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  async function open(path) {
    const response = await page.goto(new URL(path, baseUrl).toString(), {
      waitUntil: 'domcontentloaded',
      timeout: 60_000,
    });
    assert.ok(response && response.status() < 400, `GET ${path} returned ${response?.status()}`);
    await page.locator('body').waitFor();
  }

  async function checkViewport(width, height) {
    await page.setViewportSize({ width, height });
    await open('/');
    await page.getByRole('heading', { level: 1 }).waitFor({ state: 'visible' });
    const dimensions = await page.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
    }));
    assert.ok(
      dimensions.document <= dimensions.viewport + 1 && dimensions.body <= dimensions.viewport + 1,
      `Horizontal overflow at ${width}px: ${JSON.stringify(dimensions)}`,
    );

    const landmarks = await page.evaluate(() => ({
      language: document.documentElement.lang,
      main: document.querySelectorAll('main').length,
      header: document.querySelectorAll('header').length,
      h1: document.querySelectorAll('h1').length,
    }));
    assert.ok(landmarks.language, 'The document must declare a language.');
    assert.ok(landmarks.main > 0, 'The page must expose a main landmark.');
    assert.equal(landmarks.h1, 1, 'The home page must have one primary heading.');

    const unnamed = await page.evaluate(() => {
      const visible = (element) => {
        const style = getComputedStyle(element);
        return style.display !== 'none' && style.visibility !== 'hidden' && element.getClientRects().length > 0;
      };
      return [...document.querySelectorAll('a,button,input,select,textarea')]
        .filter(visible)
        .filter((element) => {
          if (element.matches('input[type="hidden"]')) return false;
          const label = element.getAttribute('aria-label')
            || element.getAttribute('title')
            || element.innerText
            || element.value
            || element.getAttribute('placeholder')
            || (element.labels && [...element.labels].map((item) => item.innerText).join(' '));
          return !label?.trim();
        })
        .map((element) => element.outerHTML.slice(0, 180));
    });
    assert.deepEqual(unnamed, [], `Visible controls without accessible names at ${width}px: ${unnamed.join('; ')}`);
    const accessibility = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    assert.deepEqual(
      accessibility.violations.map((violation) => ({ id: violation.id, impact: violation.impact, help: violation.help, nodes: violation.nodes.map((node) => node.target) })),
      [],
      `WCAG accessibility violations at ${width}px`,
    );
  }

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1440, height: 960 },
  ]) {
    await checkViewport(viewport.width, viewport.height);
    console.log(`PASS responsive home and accessible controls at ${viewport.width}x${viewport.height}`);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await open('/account');
  await page.getByRole('heading', { name: 'Welcome back.' }).waitFor({ state: 'visible' });
  const createAccount = page.getByRole('button', { name: 'Create account' });
  await createAccount.focus();
  await page.keyboard.press('Enter');
  await page.getByLabel('Display name').waitFor({ state: 'visible' });
  await page.getByRole('heading', { name: 'Start something good.' }).waitFor({ state: 'visible' });
  const accountAccessibility = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  assert.deepEqual(
    accountAccessibility.violations.map((violation) => ({ id: violation.id, impact: violation.impact, help: violation.help, nodes: violation.nodes.map((node) => node.target) })),
    [],
    'WCAG accessibility violations on account registration',
  );
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByLabel('Email address').waitFor({ state: 'visible' });
  assert.equal(await page.getByRole('button', { name: /Google/ }).isDisabled(), true);
  console.log('PASS account sign-in/registration keyboard flow, form labels, and disabled OAuth state');

  const menuButton = page.locator('button[aria-controls="mobile-site-navigation"]');
  await menuButton.focus();
  await page.keyboard.press('Enter');
  assert.equal(await menuButton.getAttribute('aria-expanded'), 'true');
  const mobileNav = page.getByRole('navigation', { name: 'Mobile navigation' });
  await mobileNav.waitFor({ state: 'visible' });
  await mobileNav.getByRole('link', { name: 'Explore workshops' }).focus();
  await page.keyboard.press('Escape');
  assert.equal(await menuButton.getAttribute('aria-expanded'), 'false');
  await mobileNav.waitFor({ state: 'hidden' });
  console.log('PASS mobile navigation opens by keyboard and closes with Escape');

  await open('/workspace/00000000-0000-4000-8000-000000000001');
  await page.getByRole('heading', { name: 'Sign in to access your workspace.' }).waitFor({ state: 'visible', timeout: 15_000 });
  assert.equal(await page.getByRole('navigation', { name: 'Organization workspace' }).count(), 0);
  console.log('PASS organization workspace does not expose tenant controls to signed-out visitors');

  await open('/platform');
  await page.getByRole('heading', { name: 'Sign in to continue.' }).waitFor({ state: 'visible', timeout: 15_000 });
  assert.equal(await page.getByRole('navigation', { name: 'Platform administration' }).count(), 0);
  console.log('PASS platform administration does not expose controls to signed-out visitors');

  assert.deepEqual(pageErrors, [], `Uncaught browser errors: ${pageErrors.join('; ')}`);
  console.log('PASS no uncaught browser runtime errors');
} catch (error) {
  failures.push(error instanceof Error ? error.stack ?? error.message : String(error));
} finally {
  await browser.close();
}

if (failures.length) {
  console.error(failures.join('\n\n'));
  process.exitCode = 1;
}
