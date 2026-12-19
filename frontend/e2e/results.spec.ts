import {test,expect} from '@playwright/test';

test('review five editable results and retain manual changes through bulk confirmation',async({page})=>{
  await page.goto('/workspace');
  await page.getByLabel('Project request').fill('Build a website. Customer login. Product filters. Wishlist. Stock alerts. Save custom measurements. Budget ₹50,000.');
  await page.getByRole('button',{name:'Analyse request'}).click();
  await page.getByRole('button',{name:'Review',exact:true}).click();
  const items=page.locator('.results details');
  await expect(items).toHaveCount(5);
  for(const item of await items.all()){
    await item.locator('summary').click();
    await expect(item.getByRole('textbox')).toBeEditable();
    await expect(item.getByRole('textbox')).toHaveValue(/.{20}/);
  }
  await items.last().getByRole('textbox').fill('A saved waist value of 81 cm persists after reload.');
  await items.last().getByRole('button',{name:'Confirm expected result'}).click();
  await expect(page.locator('.results')).toContainText('1 confirmed');
  await page.getByLabel('I’ve reviewed these results.').check();
  await page.getByRole('button',{name:'Confirm all expected results'}).click();
  await expect(page.locator('.results')).toContainText('5 confirmed');
  await page.getByRole('button',{name:'Export',exact:true}).click();
  await expect(page.locator('pre').first()).toContainText('81 cm');
});
