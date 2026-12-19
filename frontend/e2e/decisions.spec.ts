import {test,expect} from '@playwright/test';

test('notes survive navigation and review changes update the scope',async({page})=>{
  await page.goto('/workspace');
  await page.getByLabel('Project request').fill('Jewellery. Build a website. Build a website on jewellery.');
  await page.locator('.devnotes summary').click();
  await page.getByLabel('Describe note').fill('Use gold accents');
  await page.getByRole('button',{name:'Analyse request'}).click();
  await page.getByRole('button',{name:'Review',exact:true}).click();
  await expect(page.locator('.decisions>details')).toHaveCount(5);
  await page.locator('.devnotes summary').first().click();
  await expect(page.locator('.devnotes')).toContainText('Use gold accents');
  await page.locator('.decisions summary').first().click();
  const option=page.getByRole('checkbox',{name:/jewellery business/});
  await expect(option).toBeChecked();
  await option.click();
  await expect(page.locator('.decisions details[open] li small')).toHaveText('Excluded');
  await option.click();
  await expect(option).toBeChecked();
  await page.getByRole('button',{name:'Export',exact:true}).click();
  await expect(page.locator('pre').first()).toContainText('Use gold accents');
});
