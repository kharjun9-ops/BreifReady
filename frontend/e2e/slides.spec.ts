import {expect,test} from '@playwright/test';

test('customize five independent pages and hand off the saved design',async({page})=>{
  await page.setViewportSize({width:390,height:850});
  await page.goto('/workspace');
  await page.getByLabel('Project request').fill('Modernize my five-page website for $3,000.');
  await page.getByRole('button',{name:'Analyse request'}).click();
  await page.getByRole('button',{name:/Next · Clarify/}).click();
  await page.getByLabel('Search',{exact:true}).check();
  await page.getByRole('button',{name:'Confirm answer'}).click();
  await expect(page.getByText(/Saved revision 2/)).toBeVisible();
  await page.getByRole('button',{name:/Next · Design/}).click();
  await expect(page.locator('.presets button')).toHaveCount(5);
  await page.getByRole('button',{name:/C · Tech/}).click();
  await expect(page.getByRole('img',{name:'Page preview'})).toContainText('Ship at light speed');
  await page.getByLabel('Font color',{exact:true}).fill('#ebffbb');
  await expect(page.getByRole('img',{name:'Page preview'})).toHaveCSS('color','rgb(235, 255, 187)');
  await page.getByRole('button',{name:/A · Minimal/}).click();
  await expect(page.getByText('Page 1 of 5')).toBeVisible();
  const preview=page.getByRole('img',{name:'Page preview'});
  await page.getByLabel('Font',{exact:true}).selectOption('Georgia');
  await expect(preview).toHaveCSS('font-family','Georgia');
  await page.getByLabel('Background',{exact:true}).fill('#ffeeaa');
  await expect(preview).toHaveCSS('background-color','rgb(255, 238, 170)');
  await page.getByLabel('Show icons').uncheck();
  await page.getByRole('button',{name:'2 · About'}).click();
  await expect(preview).toHaveCSS('font-family','monospace');
  await expect(page.getByLabel('Show icons')).toBeChecked();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole('button',{name:'Confirm design details'}).click();
  await expect(page.getByText('Design approved',{exact:true})).toBeVisible();
  await page.reload();
  await page.getByRole('button',{name:'Design',exact:true}).click();
  await expect(preview).toHaveCSS('font-family','Georgia');
  await page.getByRole('button',{name:'Export',exact:true}).click();
  await expect(page.locator('pre').first()).toContainText(/Page 1 .*Georgia.*#ffeeaa.*icons off.*Page 5 .*icons on/);
});

test('clients can confirm their own inspiration without a preset',async({page})=>{
  await page.goto('/workspace');
  await page.getByLabel('Project request').fill('Create a website for a florist.');
  await page.getByRole('button',{name:'Analyse request'}).click();
  await page.getByRole('button',{name:'Design',exact:true}).click();
  await page.getByLabel('Your slide idea').fill('Watercolor flowers with handwritten titles');
  await page.getByRole('button',{name:'Confirm design details'}).click();
  await expect(page.getByText('Design approved',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Export',exact:true}).click();
  await expect(page.locator('pre').first()).toContainText('Watercolor flowers with handwritten titles');
});
