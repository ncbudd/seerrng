import { expect, test, type Page } from '@playwright/test';
import { testAppPath } from './testAppPath';

const paged = (results: unknown[]) => ({
  page: 1,
  totalPages: 1,
  totalResults: results.length,
  results,
});

const NATE = {
  mediaType: 'person',
  id: 1000001,
  title: 'Nate Bargatze',
  subtitle: 'Nate Bargatze: Hello World',
  owned: false,
};
const SPECIAL = {
  mediaType: 'movie',
  id: 2000001,
  title: 'Nate Bargatze: Hello World',
  year: '2023',
  owned: true,
};

export async function suggestFixtures(page: Page, asked: string[] = []) {
  await page.route('**/lumen-config.json', (r) => r.fulfill({ json: {} }));
  await page.route('**/api/v1/**', (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.slice('/api/v1'.length);
    if (path === '/auth/me')
      return route.fulfill({
        json: { id: 1, displayName: 'Viewer', permissions: 2 },
      });
    if (path === '/settings/public')
      return route.fulfill({
        json: { applicationTitle: 'SeerrNG', booksEnabled: false },
      });
    if (path === '/search/suggest') {
      const q = url.searchParams.get('q') ?? '';
      asked.push(q);
      const lower = q.toLowerCase();
      const known = lower.startsWith('nate') || lower === 'bergatze';
      return route.fulfill({
        json: {
          query: q,
          queries: [
            ...(lower === 'bergatze'
              ? [{ text: 'bargatze', kind: 'correction' }]
              : []),
            ...(known
              ? [{ text: 'Nate Bargatze stand-up specials', kind: 'intent' }]
              : []),
          ],
          people: known ? [NATE] : [],
          titles: known ? [SPECIAL] : [],
          ...(lower === 'bergatze' && { didYouMean: 'bargatze' }),
          elapsedMs: 3,
        },
      });
    }
    if (path === '/person/1000001')
      return route.fulfill({
        json: { id: 1000001, name: 'Nate Bargatze', biography: 'Comedian.' },
      });
    return route.fulfill({ json: paged([]) });
  });
}

test.describe('search suggestions in the top search box', () => {
  test.skip(
    ({ viewport }) => (viewport?.width ?? 0) < 1040,
    'the top search box is the desktop search; phones use the Search page box'
  );

  test('suggests while typing, moves with the keyboard and searches the pick', async ({
    page,
  }, info) => {
    const asked: string[] = [];
    await suggestFixtures(page, asked);
    await page.goto(testAppPath('/discover'));
    const box = page.locator('#tq');
    await box.click();
    await box.pressSequentially('nate st', { delay: 20 });
    const list = page.getByRole('listbox', { name: 'Search suggestions' });
    await expect(list).toBeVisible();
    await expect(box).toHaveAttribute('aria-expanded', 'true');
    const intent = list.getByRole('option', {
      name: /Nate Bargatze stand-up specials/,
    });
    await expect(intent).toBeVisible();
    await expect(
      list.locator('[role="option"][data-group="people"]', {
        hasText: 'Nate Bargatze',
      })
    ).toBeVisible();
    await expect(list.getByText('In library')).toBeVisible();
    // typing quickly asks once for the finished word, not for every letter
    expect(asked.length).toBeLessThan(4);
    expect(asked.at(-1)).toBe('nate st');
    await page.screenshot({ path: info.outputPath('suggest-desktop.png') });

    await box.press('ArrowDown');
    await expect(intent).toHaveAttribute('aria-selected', 'true');
    await expect(box).toHaveAttribute(
      'aria-activedescendant',
      (await intent.getAttribute('id')) as string
    );
    await box.press('Enter');
    await expect(page).toHaveURL(
      /\/search\?q=Nate\+Bargatze\+stand-up\+specials/
    );
    await expect(list).toBeHidden();
  });

  test('opens a person with a click and closes on Escape', async ({ page }) => {
    await suggestFixtures(page);
    await page.goto(testAppPath('/discover'));
    const box = page.locator('#tq');
    await box.click();
    await box.fill('nate barg');
    const list = page.getByRole('listbox', { name: 'Search suggestions' });
    await expect(list).toBeVisible();
    await box.press('Escape');
    await expect(list).toBeHidden();
    await box.press('ArrowDown');
    await expect(list).toBeVisible();
    await list.locator('[role="option"][data-group="people"]').click();
    await expect(page).toHaveURL(/\/person\/1000001$/);
  });

  test('offers a spelling correction', async ({ page }) => {
    await suggestFixtures(page);
    await page.goto(testAppPath('/discover'));
    const box = page.locator('#tq');
    await box.click();
    await box.fill('bergatze');
    const correction = page.getByRole('option', {
      name: /Did you mean bargatze/,
    });
    await expect(correction).toBeVisible();
    await correction.click();
    await expect(page).toHaveURL(/\/search\?q=bargatze/);
  });
});
