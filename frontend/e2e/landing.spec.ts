import {expect,test} from '@playwright/test';

test('cursor warp, scroll chapters, and single fade lead to the existing workspace',async({page},info)=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'From vague ideas to clear briefs.'})).toBeVisible();
  const grid=page.locator('.warped-grid');
  await expect(grid).toBeVisible();
  const before=await grid.evaluate(canvas=>(canvas as HTMLCanvasElement).toDataURL());
  await page.mouse.move(1214,175);
  await expect.poll(()=>grid.evaluate((canvas,original)=>(canvas as HTMLCanvasElement).toDataURL()!==original,before)).toBe(true);
  await page.screenshot({path:info.outputPath('landing-desktop.png')});

  const next=page.getByRole('heading',{name:'Ask the right question.'});
  await next.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  await expect(page.locator('.chapter-preview-title')).toContainText('Clarify');
  const last=page.getByRole('heading',{name:'Share your brief.'});
  await last.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  await expect(page.locator('.chapter-preview-title')).toContainText('Export');

  const enter=page.locator('.landing-close').getByRole('link',{name:'Enter workspace'});
  await enter.click();
  await expect(page.getByLabel('Project request')).toBeFocused();
  await page.waitForURL('**/workspace');
  await expect(page.getByLabel('Project request')).toBeVisible();
  await expect(page.locator('.pixel-rift')).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel('Project request')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading',{name:'From vague ideas to clear briefs.'})).toBeVisible();
});

test('mobile overview fits the viewport and keyboard entry respects reduced motion',async({page},info)=>{
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'From vague ideas to clear briefs.'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({path:info.outputPath('landing-mobile.png')});
  const enter=page.locator('.landing-stage').getByRole('link',{name:'Enter workspace'});
  await enter.focus();
  await page.keyboard.press('Enter');
  await page.waitForURL('**/workspace');
  await expect(page.locator('.pixel-rift')).toHaveCount(0);
  await expect(page.getByLabel('Project request')).toBeFocused();
  await expect(page.getByLabel('Project request')).toBeVisible();
});

