/* global process, URL, window, document, getComputedStyle, console, fetch */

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
  await page.getByLabel('Your name').waitFor({ state: 'visible' });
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
  await page.getByRole('button', { name: 'Create account' }).click();
  console.log('PASS account sign-in/registration keyboard flow, form labels, and disabled OAuth state');

  const stamp = Date.now();
  const testEmail = `browser-e2e-${stamp}@example.test`;
  const registrationResponsePromise = page.waitForResponse(
    (response) => response.url().endsWith('/api/auth/register') && response.request().method() === 'POST',
  );
  await page.getByLabel('Your name').fill('WorkshopOS Browser Test');
  await page.getByLabel('Email address').fill(testEmail);
  await page.getByLabel('Password').fill('WorkshopOS-E2E-2026!');
  await page.getByRole('button', { name: 'Create your account' }).click();
  const registrationResponse = await registrationResponsePromise;
  assert.equal(registrationResponse.status(), 201, 'Test account registration must succeed.');
  const registrationPayload = await registrationResponse.json();
  assert.ok(registrationPayload.accessToken, 'Registration must return an access token.');
  const accessToken = registrationPayload.accessToken;

  const organizationResult = await page.evaluate(async (token) => {
    const response = await fetch('/api/backend/organizations', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Browser E2E Studio',
        slug: 'browser-e2e-studio',
        timezone: 'Africa/Addis_Ababa',
      }),
    });
    const payload = await response.json();
    return { status: response.status, organization: payload.organization };
  }, accessToken);
  assert.equal(organizationResult.status, 201, 'The test account must be able to create an organization.');
  const organization = organizationResult.organization;
  assert.ok(organization?.id && organization?.slug, 'Organization response must include its ID and slug.');

  await open('/workspace/' + organization.id);
  await page.getByRole('heading', { name: 'Browser E2E Studio' }).waitFor({ state: 'visible' });
  assert.equal(await page.getByRole('navigation', { name: 'Organization workspace' }).count(), 1);
  const workspaceMenuButton = page.locator('button[aria-controls="workspace-navigation"]');
  await workspaceMenuButton.focus();
  await page.keyboard.press('Enter');
  assert.equal(await workspaceMenuButton.getAttribute('aria-expanded'), 'true');
  const workspaceNavigation = page.getByRole('navigation', { name: 'Organization workspace' });
  await workspaceNavigation.waitFor({ state: 'visible' });
  await workspaceNavigation.getByRole('link', { name: 'Overview' }).focus();
  await page.keyboard.press('Escape');
  assert.equal(await workspaceMenuButton.getAttribute('aria-expanded'), 'false');
  await workspaceNavigation.waitFor({ state: 'hidden' });
  const workspaceAccessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  assert.deepEqual(workspaceAccessibility.violations.map((violation) => violation.id), [], 'Workspace WCAG accessibility scan');
  console.log('PASS authenticated organization workspace, keyboard navigation, and accessibility');

  const workshopTitle = 'Browser E2E Workshop ' + stamp;
  await open('/workspace/' + organization.id + '/workshops');
  await page.getByLabel('Workshop title').fill(workshopTitle);
  await page.getByRole('button', { name: 'Create draft' }).click();
  const workshopArticle = page.locator('article').filter({ hasText: workshopTitle });
  await workshopArticle.waitFor({ state: 'visible' });
  await workshopArticle.getByRole('button', { name: 'Publish' }).click();
  await page.getByRole('status').filter({ hasText: 'Workshop published.' }).waitFor({ state: 'visible' });
  const workshopList = await page.evaluate(async ({ token, organizationId }) => {
    const response = await fetch('/api/backend/organizations/' + organizationId + '/workshops', {
      headers: { authorization: 'Bearer ' + token },
    });
    const payload = await response.json();
    return { status: response.status, workshops: payload.workshops };
  }, { token: accessToken, organizationId: organization.id });
  assert.equal(workshopList.status, 200);
  const workshop = workshopList.workshops.find((item) => item.title === workshopTitle);
  assert.ok(workshop?.id && workshop?.slug, 'Published workshop must be returned by the organization API.');
  console.log('PASS workshop creation and publishing through the organization UI');

  await open('/workspace/' + organization.id + '/venues');
  await page.getByLabel('Venue name').fill('Browser E2E Venue');
  await page.getByLabel('Timezone').fill('Africa/Addis_Ababa');
  await page.getByLabel('Address').fill('Test address, Addis Ababa');
  await page.getByRole('button', { name: 'Add venue' }).click();
  await page.getByRole('status').filter({ hasText: 'Venue created.' }).waitFor({ state: 'visible' });
  const venueList = await page.evaluate(async ({ token, organizationId }) => {
    const response = await fetch('/api/backend/organizations/' + organizationId + '/venues', {
      headers: { authorization: 'Bearer ' + token },
    });
    const payload = await response.json();
    return { status: response.status, venues: payload.venues };
  }, { token: accessToken, organizationId: organization.id });
  assert.equal(venueList.status, 200);
  const venue = venueList.venues.find((item) => item.name === 'Browser E2E Venue');
  assert.ok(venue?.id, 'Created venue must be returned by the organization API.');
  console.log('PASS venue creation through the organization UI');

  await open('/workspace/' + organization.id + '/sessions');
  const start = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const localDateTime = (date) => {
    const pad = (value) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  };
  const sessionTitle = 'Browser E2E Session ' + stamp;
  await page.getByLabel('Workshop').selectOption(workshop.id);
  await page.getByLabel('Session title').fill(sessionTitle);
  await page.getByLabel('Starts at').fill(localDateTime(start));
  await page.getByLabel('Ends at').fill(localDateTime(end));
  await page.getByLabel('Capacity').fill('3');
  await page.getByLabel('Venue').selectOption(venue.id);
  await page.getByRole('button', { name: 'Create session' }).click();
  await page.getByText(sessionTitle, { exact: true }).waitFor({ state: 'visible' });
  const sessionList = await page.evaluate(async ({ token, organizationId }) => {
    const response = await fetch('/api/backend/organizations/' + organizationId + '/sessions', {
      headers: { authorization: 'Bearer ' + token },
    });
    const payload = await response.json();
    return { status: response.status, sessions: payload.sessions };
  }, { token: accessToken, organizationId: organization.id });
  assert.equal(sessionList.status, 200);
  const session = sessionList.sessions.find((item) => item.title === sessionTitle);
  assert.ok(session?.id, 'Created session must be returned by the organization API.');
  console.log('PASS session scheduling and capacity setup through the organization UI');

  await open('/workshops/' + organization.slug + '/' + workshop.slug);
  await page.getByRole('heading', { name: workshopTitle }).waitFor({ state: 'visible' });
  await page.getByRole('button', { name: 'Reserve place' }).click();
  await page.getByLabel('Places').selectOption('2');
  await page.getByRole('button', { name: 'Confirm reservation' }).click();
  await page.getByText('Reserved', { exact: true }).waitFor({ state: 'visible', timeout: 15_000 });
  await open('/account/reservations');
  await page.getByText(workshopTitle, { exact: true }).waitFor({ state: 'visible' });
  console.log('PASS customer workshop discovery, reservation creation, and reservation history');

  await open('/workspace/' + organization.id + '/sessions/' + session.id + '/participants');
  await page.getByRole('heading', { name: 'Session participants' }).waitFor({ state: 'visible' });
  await page.getByText(testEmail).waitFor({ state: 'visible' });
  console.log('PASS organization participant view reflects the customer reservation');

  await open('/workspace/' + organization.id + '/team');
  const inviteEmail = `teammate-${stamp}@example.test`;
  await page.getByLabel('Email address').fill(inviteEmail);
  await page.getByLabel('Organization role').selectOption('STAFF');
  await page.getByRole('button', { name: 'Send invitation' }).click();
  await page.getByRole('status').filter({ hasText: 'Invitation created.' }).waitFor({ state: 'visible' });
  const invitationArticle = page.locator('article').filter({ hasText: inviteEmail });
  await invitationArticle.waitFor({ state: 'visible' });
  page.once('dialog', (dialog) => dialog.accept());
  await invitationArticle.getByRole('button', { name: 'Revoke' }).click();
  await page.getByRole('status').filter({ hasText: 'Invitation revoked.' }).waitFor({ state: 'visible' });
  console.log('PASS organization invitation creation and revocation');

  await open('/platform');
  await page.getByRole('heading', { name: 'Platform access required.' }).waitFor({ state: 'visible', timeout: 15_000 });
  assert.equal(await page.getByRole('navigation', { name: 'Platform administration' }).count(), 0);
  console.log('PASS organization owner is denied platform administration controls');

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
  await page.getByRole('alert').waitFor({ state: 'visible', timeout: 15_000 });
  assert.equal(await page.getByRole('navigation', { name: 'Organization workspace' }).count(), 0);
  console.log('PASS authenticated user cannot open an unrelated tenant workspace');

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
