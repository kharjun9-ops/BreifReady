import {expect,test} from '@playwright/test';
import {readFileSync} from 'node:fs';

test('a judge can take one request from evidence through approved PDF', async ({page,context},info)=>{
  test.setTimeout(75000);
  await page.goto('/');
  await page.getByRole('link',{name:'Enter workspace'}).first().click();
  await page.waitForURL('**/workspace');
  const original='Create a website. Require customer login. The design should be modern. Our budget is ₹50,000.';
  await page.getByLabel('Project request').fill(original);
  await page.getByRole('button',{name:'Check my request'}).click();
  await expect(page.locator('#source-panel blockquote')).toHaveText(original);
  await page.getByRole('button',{name:/Features Require customer login/}).click();
  await expect(page.locator('#source-panel mark')).toHaveText('Require customer login.');
  await expect(page.getByText('Matches the original wording',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Cancel',exact:true}).click();

  await page.getByRole('button',{name:'Answer questions'}).click();
  await expect(page.getByRole('heading',{name:'Questions about your project'})).toBeVisible();
  for(const name of ['What other features do you need?','Do you need any other pages, files or finished work?','Is there another goal you want to achieve?']){
    await expect(page.getByRole('heading',{name})).toBeVisible();
    await page.getByRole('button',{name:'Nothing else to add'}).click();
  }
  await page.getByRole('button',{name:'Decide later'}).click();
  await expect(page.getByRole('heading',{name:'Questions for later'})).toBeVisible();

  await page.getByRole('button',{name:'Design ideas',exact:true}).click();
  await page.getByLabel('Minimalist',{exact:true}).check();
  await page.getByLabel('Color scheme',{exact:true}).selectOption('linen');
  await page.getByLabel('Spacing').fill('Use generous spacing between sections');
  await page.getByLabel('The design should be modern.',{exact:true}).check();
  await page.getByRole('button',{name:'Confirm design details'}).click();
  await expect(page.getByText('Design approved',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Design ideas',exact:true})).toHaveAccessibleDescription('Complete');

  await page.getByRole('button',{name:'Cost & time',exact:true}).click();
  await page.getByLabel('Hourly rate',{exact:true}).fill('500');
  await page.getByLabel('Hours available per week',{exact:true}).fill('20');
  await page.getByLabel('Other costs',{exact:true}).fill('2000');
  for(const [name,low,high] of [['Require customer login.','10','20'],['website','30','40']]){
    const item=page.locator('.effort-item').filter({has:page.getByRole('heading',{name,exact:true})});
    await item.getByLabel('Enter my own hours').check();
    await item.getByLabel('Minimum hours',{exact:true}).fill(low);
    await item.getByLabel('Maximum hours',{exact:true}).fill(high);
  }
  await page.getByRole('button',{name:'Save and update estimate'}).click();
  await expect(page.locator('.estimate-metrics')).toContainText(/22,000.*32,000/);

  await page.getByRole('button',{name:'Approve brief',exact:true}).click();
  await expect(page.getByRole('button',{name:/Approve version/})).toBeDisabled();
  await page.getByRole('button',{name:'Confirm expected result'}).click();
  await expect(page.getByText('Reviewed',{exact:true})).toBeVisible();
  await page.getByLabel(/I checked the request/).check();
  await page.getByRole('button',{name:/Approve version/}).click();
  await expect(page.getByText(/Version \d+ approved on/)).toBeVisible();
  await expect(page.getByRole('button',{name:'Approve brief',exact:true})).toHaveAccessibleDescription('Complete');

  await page.reload();
  await page.getByRole('button',{name:'Copy or save',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Approved brief'})).toBeVisible();
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  for(const [i,expected] of [/22,000 - 32,000 INR/,/Require customer login/,/^1\./].entries()){
    await page.getByRole('button',{name:'Copy',exact:true}).nth(i).click();
    await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toMatch(expected);
  }
  const ready=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download PDF'}).click();
  const pdf=await ready;
  await expect(page.getByRole('button',{name:'Copy or save',exact:true})).toHaveAccessibleDescription('Complete');
  expect(pdf.suggestedFilename()).toMatch(/^BriefReady-approved-r\d+\.pdf$/);
  const path=info.outputPath('judge-approved.pdf');
  await pdf.saveAs(path);
  expect(readFileSync(path).subarray(0,5).toString()).toEqual('%PDF-');
});

test('a stale tab keeps the entered decision and offers recovery',async({page,context})=>{
  await page.goto('/workspace');
  await page.getByLabel('Project request').fill('Create a website.');
  await page.getByRole('button',{name:'Check my request'}).click();
  await page.getByRole('button',{name:'Add a detail',exact:true}).click();
  await page.getByLabel('What should the brief say?').fill('Local unsaved decision');
  const other=await context.newPage();
  await other.goto('/workspace');
  await other.getByRole('button',{name:'Add a detail',exact:true}).click();
  await other.getByLabel('What should the brief say?').fill('New decision in the other tab');
  await other.getByRole('button',{name:'Save detail'}).click();
  await expect(other.getByText('Saved version 2',{exact:false})).toBeVisible();
  await page.getByRole('button',{name:'Save detail'}).click();
  await expect(page.getByRole('alert')).toContainText('This draft changed');
  await expect(page.getByLabel('What should the brief say?')).toHaveValue('Local unsaved decision');
  await page.getByRole('button',{name:'Load latest version'}).click();
  await expect(page.getByRole('button',{name:/New decision in the other tab/})).toBeVisible();
});

