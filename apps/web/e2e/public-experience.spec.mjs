/* global window, document, URL */

import { expect, test } from '@playwright/test';
import axeModule from '@axe-core/playwright';

const AxeBuilder = axeModule.default ?? axeModule;

async function waitForEntranceAnimations(page) {
  await page.locator('main').first().evaluate(async (main) => {
    const animations = main.getAnimations({ subtree: true }).filter(
      (animation) => animation.effect?.getTiming().iterations !== Infinity,
    );
    await Promise.all(animations.map((animation) => animation.finished.catch(() => undefined)));
  });
}

test.describe('public customer experience', () => {
  test('renders a usable discovery page and labelled workshop search', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Less watching');
    await expect(page.getByRole('search')).toBeVisible();
    await expect(page.getByRole('searchbox', { name: 'Search workshops' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /find your next thing/i })).toBeVisible();
  });

  test('mobile navigation opens, supports Escape, and returns focus to its trigger', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/');

    const trigger = page.locator('button[aria-controls="mobile-site-navigation"]').first();
    const navigation = page.getByRole('navigation', { name: 'Mobile navigation' });
    await expect(trigger).toBeVisible();
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(navigation).toBeVisible();

    await navigation.getByRole('link', { name: 'Explore workshops' }).focus();
    await page.keyboard.press('Escape');
    await expect(navigation).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test('account access controls expose labels and disabled future providers clearly', async ({ page }) => {
    await page.goto('/account');
    await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
    await expect(page.getByLabel('Email address')).toBeVisible();
    await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /continue with google/i })).toBeDisabled();

    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByLabel('Your name')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Start something good.' })).toBeVisible();
  });

  test('public pages have no serious or critical automated accessibility violations', async ({ page }) => {
    for (const path of ['/', '/account', '/workspace']) {
      await page.goto(path);
      await page.locator('main').first().waitFor({ state: 'visible' });
      await waitForEntranceAnimations(page);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      const blocking = results.violations.filter((violation) =>
        ['serious', 'critical'].includes(violation.impact ?? ''),
      );
      expect(
        blocking,
        path + ' accessibility violations: ' + JSON.stringify(
          blocking.map(({ id, impact, description, nodes }) => ({
            id,
            impact,
            description,
            targets: nodes.map((node) => node.target),
          })),
        ),
      ).toEqual([]);
    }
  });

  test('key customer routes do not overflow common mobile, tablet, and desktop widths', async ({ page }) => {
    for (const width of [360, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of ['/', '/account', '/workspace']) {
        await page.goto(path);
        const dimensions = await page.evaluate(() => ({
          viewport: window.innerWidth,
          document: document.documentElement.scrollWidth,
          body: document.body.scrollWidth,
        }));
        expect(
          dimensions.document,
          path + ' overflows at ' + width + 'px: ' + JSON.stringify(dimensions),
        ).toBeLessThanOrEqual(dimensions.viewport);
        expect(dimensions.body).toBeLessThanOrEqual(dimensions.viewport);
      }
    }
  });
  test('customer booking and organization operations work end to end', async ({ page }) => {
    test.setTimeout(120_000);
    const stamp = Date.now();
    const email = `browser-e2e-${stamp}@example.test`;
    const organizationSlug = `browser-e2e-${stamp}`;
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/workspace/new');
    await page.getByRole('link', { name: 'Sign in or create account' }).click();
    await page.getByRole('button', { name: 'Create account' }).click();

    const registrationPromise = page.waitForResponse(
      (response) => new URL(response.url()).pathname === '/api/auth/register',
    );
    await page.getByLabel('Your name').fill('WorkshopOS Browser Test');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('WorkshopOS-E2E-2026!');
    await page.getByRole('button', { name: 'Create your account' }).click();
    const registration = await registrationPromise;
    expect(registration.status()).toBe(201);
    await expect(page).toHaveURL(/\/workspace\/new$/);

    const organizationCreateResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/backend/organizations' &&
        response.request().method() === 'POST',
    );
    await page.getByRole('textbox', { name: 'Organization name', exact: true }).fill('Browser E2E Studio');
    await page.getByPlaceholder('sample-studio').fill(organizationSlug);
    await page.getByLabel('Default timezone').fill('Africa/Addis_Ababa');
    await page.getByRole('button', { name: 'Create workspace' }).click();
    const organizationCreated = await organizationCreateResponse;
    expect(organizationCreated.status()).toBe(201);
    const organizationPayload = await organizationCreated.json();
    const organization = organizationPayload.organization;
    expect(organization?.id).toBeTruthy();
    await expect(page).toHaveURL(new RegExp('/workspace/' + organization.id));

    await page.goto('/workspace/' + organization.id);
    await expect(page.getByRole('heading', { name: 'Browser E2E Studio' })).toBeVisible();
    await waitForEntranceAnimations(page);
    const workspaceAccessibility = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    const workspaceBlocking = workspaceAccessibility.violations.filter((violation) =>
      ['serious', 'critical'].includes(violation.impact ?? ''),
    );
    expect(workspaceBlocking, 'Organization workspace accessibility: ' + JSON.stringify(workspaceBlocking.map((item) => item.id))).toEqual([]);
    const workspaceDimensions = await page.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
    }));
    expect(workspaceDimensions.document).toBeLessThanOrEqual(workspaceDimensions.viewport);
    expect(workspaceDimensions.body).toBeLessThanOrEqual(workspaceDimensions.viewport);
    const workspaceMenu = page.locator('button[aria-controls="workspace-navigation"]');
    await workspaceMenu.focus();
    await page.keyboard.press('Enter');
    await expect(workspaceMenu).toHaveAttribute('aria-expanded', 'true');
    const workspaceNavigation = page.getByRole('navigation', { name: 'Organization workspace' });
    await expect(workspaceNavigation).toBeVisible();
    await workspaceNavigation.getByRole('link', { name: 'Overview' }).focus();
    await page.keyboard.press('Escape');
    await expect(workspaceNavigation).toBeHidden();
    await expect(workspaceMenu).toBeFocused();

    const workshopTitle = 'Browser E2E Workshop ' + stamp;
    await page.goto('/workspace/' + organization.id + '/workshops');
    await page.getByLabel('Workshop title').fill(workshopTitle);
    const workshopCreateResponse = page.waitForResponse((response) =>
      new URL(response.url()).pathname === '/api/backend/organizations/' + organization.id + '/workshops' &&
      response.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Create draft' }).click();
    const workshopCreated = await workshopCreateResponse;
    expect(workshopCreated.status()).toBe(201);
    const workshopPayload = await workshopCreated.json();
    const workshop = workshopPayload.workshop;
    expect(workshop?.slug).toBeTruthy();
    const workshopRow = page.locator('article').filter({ hasText: workshopTitle });
    await expect(workshopRow).toBeVisible();

    await page.goto('/workspace/' + organization.id + '/venues');
    await page.getByLabel('Venue name').fill('Browser E2E Venue');
    await page.getByLabel('Timezone').fill('Africa/Addis_Ababa');
    await page.getByLabel('Address').fill('Test address, Addis Ababa');
    const venueCreateResponse = page.waitForResponse((response) =>
      new URL(response.url()).pathname === '/api/backend/organizations/' + organization.id + '/venues' &&
      response.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Add venue' }).click();
    const venueCreated = await venueCreateResponse;
    expect(venueCreated.status()).toBe(201);
    const venuePayload = await venueCreated.json();
    const venue = venuePayload.venue;
    expect(venue?.id).toBeTruthy();
    await expect(page.getByRole('status')).toContainText('Venue created.');

    const refreshRequests = [];
    const trackRefreshRequest = (request) => {
      if (new URL(request.url()).pathname === '/api/auth/refresh') refreshRequests.push(request);
    };
    page.on('request', trackRefreshRequest);
    await page.goto('/workspace/' + organization.id + '/sessions');
    const start = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const localDateTime = (date) => {
      const pad = (value) => String(value).padStart(2, '0');
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
    };
    const sessionTitle = 'Browser E2E Session ' + stamp;
    const sessionForm = page.locator('form').filter({
      has: page.getByRole('heading', { name: 'Schedule a session' }),
    });
    await expect(sessionForm).toBeVisible();
    const workshopSelect = sessionForm.locator('select').first();
    await expect(workshopSelect.locator('option').filter({ hasText: workshopTitle })).toHaveCount(1);
    expect(refreshRequests, 'Workspace data loading must share one refresh-token rotation.').toHaveLength(1);
    page.off('request', trackRefreshRequest);
    await workshopSelect.selectOption(workshop.id);
    await sessionForm.getByLabel('Session title').fill(sessionTitle);
    await sessionForm.getByLabel('Starts at').fill(localDateTime(start));
    await sessionForm.getByLabel('Ends at').fill(localDateTime(end));
    await sessionForm.getByLabel('Capacity').fill('3');
    await sessionForm.getByLabel('Venue').selectOption(venue.id);
    const sessionCreateResponse = page.waitForResponse((response) =>
      new URL(response.url()).pathname === '/api/backend/organizations/' + organization.id + '/sessions' &&
      response.request().method() === 'POST',
    );
    await sessionForm.getByRole('button', { name: 'Create session' }).click();
    const sessionCreated = await sessionCreateResponse;
    expect(sessionCreated.status()).toBe(201);
    const sessionPayload = await sessionCreated.json();
    const session = sessionPayload.session;
    expect(session?.id).toBeTruthy();
    await expect(page.getByText(sessionTitle, { exact: true })).toBeVisible();

    // Publishing requires at least one future scheduled session.
    await page.goto('/workspace/' + organization.id + '/workshops');
    const publishRow = page.locator('article').filter({ hasText: workshopTitle });
    await publishRow.getByRole('button', { name: 'Publish' }).click();
    await expect(page.getByRole('status')).toContainText('Workshop published.');

    const publicWorkshopResponse = page.waitForResponse((response) =>
      new URL(response.url()).pathname === '/api/public/organizations/' + organization.slug + '/workshops/' + workshop.slug,
    );
    await page.goto('/workshops/' + organization.slug + '/' + workshop.slug);
    await expect(page.getByRole('heading', { name: workshopTitle })).toBeVisible();
    const publicWorkshopResult = await publicWorkshopResponse;
    expect(publicWorkshopResult.status(), 'Public workshop detail request must succeed.').toBe(200);
    const publicWorkshopPayload = await publicWorkshopResult.json();
    expect(
      publicWorkshopPayload.workshop?.upcomingSessions?.map((item) => item.id),
      'The published workshop API response must include the session just created: ' + JSON.stringify(publicWorkshopPayload),
    ).toContain(session.id);
    const chooseTimeButton = page.getByRole('button', { name: 'Choose this time' });
    await expect(
      chooseTimeButton,
      'A future session with remaining capacity and an open booking window must expose its booking action. Page text: ' +
        (await page.locator('main').innerText()),
    ).toBeVisible({ timeout: 15_000 });
    await chooseTimeButton.click();
    await page.getByLabel('Number of places').selectOption('2');
    await page.getByRole('button', { name: 'Confirm reservation' }).click();
    await expect(page.getByRole('status')).toContainText('You’re booked');
    await page.goto('/account/reservations');
    await expect(page.getByText(workshopTitle, { exact: true })).toBeVisible();

    await page.goto('/workspace/' + organization.id + '/sessions/' + session.id + '/participants');
    await expect(page.getByRole('heading', { name: 'Session participants' })).toBeVisible();
    await expect(page.getByText(email)).toBeVisible();

    await page.goto('/workspace/' + organization.id + '/team');
    const inviteEmail = `teammate-${stamp}@example.test`;
    await page.getByLabel('Email address').fill(inviteEmail);
    await page.getByLabel('Organization role').selectOption('STAFF');
    await page.getByRole('button', { name: 'Send invitation' }).click();
    await expect(page.getByRole('status')).toContainText('Invitation created.');
    const invitation = page.locator('article').filter({ hasText: inviteEmail });
    await expect(invitation).toBeVisible();
    page.once('dialog', (dialog) => dialog.accept());
    await invitation.getByRole('button', { name: 'Revoke' }).click();
    await expect(page.getByRole('status')).toContainText('Invitation revoked.');

    await page.goto('/platform');
    await expect(page.getByRole('heading', { name: 'Platform access required.' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Platform administration' })).toHaveCount(0);
    await page.goto('/workspace/00000000-0000-4000-8000-000000000001');
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Organization workspace' })).toHaveCount(0);
  });
});
