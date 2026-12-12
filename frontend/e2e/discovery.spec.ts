import {expect, test} from '@playwright/test';

for (const width of [390, 1440]) {
  test('review and resume at width '+width, async ({page, context}, info) => {
    await page.setViewportSize({width,height:900});
    await page.goto('/workspace');
    await page.getByLabel('Project request').fill('Build a modern website quickly.');
    await page.getByRole('button',{name:'Analyse request'}).click();
    await expect(page.getByText('Original request',{exact:true})).toBeVisible();
    await page.screenshot({path:info.outputPath('review-'+width+'.png')});
    await page.getByRole('button',{name:'Add decision',exact:true}).click();
    await page.getByLabel('Field',{exact:true}).selectOption('Budget');
    await page.getByLabel('Decision or correction').fill('₹50,000');
    await page.getByLabel('I’ve added all the details for this topic').check();
    await page.getByRole('button',{name:'Save decision'}).click();
    await expect(page.getByText('Saved revision 2',{exact:false})).toBeVisible();
    await page.reload();
    await page.getByRole('button',{name:'Export',exact:true}).click();
    await expect(page.locator('pre').first()).toContainText('Budget: ₹50,000');
    await expect(page.locator('pre').nth(1)).toHaveText('☐ website');
    await context.grantPermissions(['clipboard-read','clipboard-write']);
    await page.getByRole('button',{name:'Copy',exact:true}).nth(2).click();
    expect(await page.evaluate(()=>navigator.clipboard.readText())).toContain('1.');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    page.once('dialog',d=>d.accept());
    await page.getByRole('button',{name:'Delete draft'}).click();
    await expect(page.getByLabel('Project request')).toBeVisible();
    await expect(page.locator('[aria-current="step"]')).toHaveAccessibleName('Describe');
    await page.getByRole('button',{name:'Use an example'}).click();
    await page.getByRole('button',{name:'Analyse request'}).click();
    await expect(page.locator('[aria-current="step"]')).toHaveAccessibleName('Review');
  });
}
