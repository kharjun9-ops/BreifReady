import {test,expect} from '@playwright/test';

test('answer, defer, prioritise and resume the live scope',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/workspace');
  await page.getByLabel('Project request').fill('Accept online payments. Require customer login.');
  await page.getByRole('button',{name:'Analyse request'}).click();
  await page.getByRole('button',{name:'Grill Me',exact:true}).click();
  await page.getByLabel('UPI',{exact:true}).check();
  await page.getByRole('button',{name:'Confirm answer'}).click();
  await expect(page.getByRole('heading',{name:'Which payment methods must customers be able to use?'})).toHaveCount(0);
  await page.getByRole('button',{name:'Decide later'}).click();
  await expect(page.getByRole('heading',{name:'Deferred questions'})).toBeVisible();
  await page.locator('summary').filter({hasText:'Suggested'}).click();
  await page.getByRole('button',{name:'Accept suggestion'}).click();
  await page.locator('summary').filter({hasText:'Confirmed'}).click();
  const item=page.locator('.scope-item').filter({hasText:'Password recovery'});
  await item.getByLabel('Priority').selectOption('Could have');
  await expect(item.getByLabel('Priority')).toHaveValue('Could have');
  await page.getByText('Scratchpad',{exact:true}).click();
  await page.getByLabel('Private draft notes').fill('Ask the team privately');
  await expect(page.locator('.notes [role=status]')).toHaveText('Saved separately from scope');
  await page.reload();
  await page.getByRole('button',{name:'Handoff',exact:true}).click();
  await expect(page.locator('pre').first()).toContainText('UPI');
  await expect(page.locator('pre').first()).toContainText('Could have: Password recovery');
  await expect(page.locator('pre').first()).not.toContainText('Ask the team privately');
});
