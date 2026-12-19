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
    await expect(page.getByRole('navigation',{name:'Project steps'})).toHaveCount(0);
    await page.getByRole('button',{name:'Use an example'}).click();
    await page.getByRole('button',{name:'Analyse request'}).click();
    await expect(page.locator('[aria-current="step"]')).toHaveAccessibleName('Requirements');
  });
}

test('restaurant review keeps the original and clarifies theme and login access',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/workspace');
  const original='I want a website from my restaurant it should be a burger restaurant that I am making I want you to make a website and add login credential and i want theme to be foodie related';
  await page.getByLabel('Project request').fill(original);
  await page.getByRole('button',{name:'Analyse request'}).click();
  await expect(page.locator('#source-panel blockquote')).toHaveText('I want a website for my burger restaurant with login and a food-inspired theme');
  await page.getByText('View original request',{exact:true}).click();
  await expect(page.locator('#project-details details p').first()).toHaveText(original);
  const review=page.locator('.requirements');
  await expect(review.locator('ol li')).toHaveCount(3);
  await review.getByRole('button',{name:'Suggested (6)'}).click();
  await expect(review.getByText('Menu with photos and prices',{exact:true}).first()).toBeVisible();
  await review.getByRole('button',{name:'Unclear (2)'}).click();
  await expect(review.getByText('Food-inspired theme',{exact:true})).toBeVisible();
  await review.getByRole('button',{name:'Clarify Login access'}).click();
  await expect(page.getByRole('heading',{name:'Who needs to sign in?'})).toBeVisible();
  await expect(page.getByText('Both customers and staff',{exact:true})).toBeVisible();
});
