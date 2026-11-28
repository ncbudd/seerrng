import type { Page } from '@playwright/test';

// Phones fold settings groups (You, Administration) behind their titles. Opens every folded
// group on the page so a test can check what is inside; wider screens show them open already.
// Groups can appear as the page's data arrives, so it keeps looking for a moment.
export async function openPhoneSections(page: Page) {
  const closed = page.locator('details.phone-section:not([open]) > summary');
  await closed.first().waitFor({ timeout: 3000 }).catch(() => {});
  const until = Date.now() + 1500;
  while (Date.now() < until) {
    if (await closed.count()) await closed.first().click();
    else await page.waitForTimeout(150);
  }
}
