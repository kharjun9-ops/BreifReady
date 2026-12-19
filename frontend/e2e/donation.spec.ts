import {test,expect} from '@playwright/test';

test('donation clarification, editable results and bulk review',async({page})=>{
  await page.goto('/workspace');
  await page.getByLabel('Project request').fill('I need a website for my donation business. build a donation asap.Customers must be able to log in n upload image. The design should be simple n professional. Our budget is ₹50,000.');
  await page.getByRole('button',{name:'Analyse request'}).click();
  await expect(page.locator('aside blockquote')).toContainText('log in and upload images');
  await page.getByRole('button',{name:'Unclear (3)'}).click();
  await page.getByRole('button',{name:'Clarify',exact:true}).first().click();
  await page.getByLabel('Physical items',{exact:true}).check();
  await page.getByRole('button',{name:'Confirm answer'}).click();
  await expect(page.getByRole('heading',{name:/uploaded images/})).toBeVisible();
  await page.getByRole('button',{name:'Approve',exact:true}).click();
  const check=page.getByLabel('I’ve reviewed these results.');
  const result=page.getByLabel('Expected result',{exact:true}).last();
  await expect(result).toHaveValue(/upload/);
  await result.fill('The image is displayed.');
  await expect(check).toBeDisabled();
  await page.getByRole('button',{name:'Confirm expected result'}).last().click();
  await check.check();
  await page.getByRole('button',{name:'Confirm all expected results'}).click();
  await expect(page.getByText('Reviewed',{exact:true})).toHaveCount(2);
  await expect(result).toHaveValue('The image is displayed.');
});
