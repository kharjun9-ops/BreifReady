import {expect,test} from '@playwright/test';
import {readFileSync} from 'node:fs';

test('save an estimate and download the current draft as a PDF',async({page},testInfo)=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/workspace');
  await page.getByLabel('Project request').fill('Create a website. Our budget is ₹50,000.');
  await page.getByRole('button',{name:'Analyse request'}).click();
  await page.getByRole('button',{name:'Visuals',exact:true}).click();
  await page.getByLabel('Minimalist',{exact:true}).check();
  await page.getByLabel('Palette',{exact:true}).selectOption('linen');
  await page.getByLabel('Spacing detail').fill('Use wide margins around primary content.');
  await page.getByRole('button',{name:'Confirm design details'}).click();
  await expect(page.getByText('Design approved',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Estimate',exact:true}).click();
  await page.getByLabel('Hourly rate',{exact:true}).fill('500');
  await page.getByLabel('Productive hours per week',{exact:true}).fill('20');
  await page.getByLabel('Known external charges',{exact:true}).fill('2000');
  await page.getByLabel('Use custom effort range').check();
  await page.getByLabel('Minimum hours',{exact:true}).fill('40');
  await page.getByLabel('Maximum hours',{exact:true}).fill('60');
  await page.getByRole('button',{name:'Save assumptions and recalculate'}).click();
  const estimate = page.locator('.estimate-metrics');
  await expect(estimate).toContainText(/22,000.*32,000/);
  await expect(estimate).toContainText(/2.*3 weeks/);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.reload();
  await page.getByRole('button',{name:'Handoff',exact:true}).click();
  await expect(page.locator('pre').first()).toContainText('22,000 - 32,000 INR');
  const received=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download PDF'}).click();
  const pdf=await received;
  expect(pdf.suggestedFilename()).toMatch(/^BriefReady-draft-r\d+\.pdf$/);
  const file=testInfo.outputPath('brief-demo.pdf');
  await pdf.saveAs(file);
  expect(readFileSync(file).subarray(0,5).toString()).toBe('%PDF-');
});

