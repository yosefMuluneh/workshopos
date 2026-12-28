/* global window, document */

import { expect, test } from '@playwright/test';
import axeModule from '@axe-core/playwright';

const AxeBuilder = axeModule.default ?? axeModule;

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

    const trigger = page.getByRole('button', { name: 'Open navigation menu' });
    const navigation = page.getByRole('navigation', { name: 'Mobile navigation' });
    await expect(trigger).toBeVisible();
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(navigation).toBeVisible();

    await navigation.getByRole('link', { name: 'Explore workshops' }).focus();
    await page.keyboard.press('Escape');
    await expect(navigation).toBeHidden();
    await expect(page.getByRole('button', { name: 'Open navigation menu' })).toBeFocused();
  });

  test('account access controls expose labels and disabled future providers clearly', async ({ page }) => {
    await page.goto('/account');
    await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
    await expect(page.getByLabel('Email address')).toBeVisible();
    await expect(page.getByLabel('Password')).toBeVisible();
    await expect(page.getByRole('button', { name: /continue with google/i })).toBeDisabled();

    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByLabel('Your name')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Start something good.' })).toBeVisible();
  });

  test('public pages have no serious or critical automated accessibility violations', async ({ page }) => {
    for (const path of ['/', '/account', '/workspace']) {
      await page.goto(path);
      await page.locator('main').first().waitFor({ state: 'visible' });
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
});
