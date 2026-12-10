import {expect, test} from '@playwright/test';

for (const width of [390, 1440]) {
  test('review and resume at width '+width, async ({page, context}) => {
    await page.setViewportSize({width,height:900});
    await page.goto('/workspace');
    await page.getByLabel('Project request').fill('Build a modern website quickly.');
    await page.getByRole('button',{name:'Analyse request'}).click();
    await expect(page.getByText('Original request',{exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Add decision',exact:true}).click();
    await page.getByLabel('Field',{exact:true}).selectOption('Budget');
    await page.getByLabel('Decision or correction').fill('₹50,000');
    await page.getByLabel('This field is fully specified').check();
    await page.getByRole('button',{name:'Save decision'}).click();
    await expect(page.getByText('Saved revision 2',{exact:false})).toBeVisible();
    await page.reload();
    await page.getByRole('button',{name:'Handoff',exact:true}).click();
    await expect(page.locator('pre').first()).toContainText('Budget: ₹50,000');
    await expect(page.locator('pre').nth(1)).toHaveText('☐ website');
    await context.grantPermissions(['clipboard-read','clipboard-write']);
    await page.getByRole('button',{name:'Copy',exact:true}).nth(2).click();
    expect(await page.evaluate(()=>navigator.clipboard.readText())).toContain('1.');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    page.once('dialog',d=>d.accept());
    await page.getByRole('button',{name:'Delete draft'}).click();
    await expect(page.getByLabel('Project request')).toBeVisible();
  });
}
