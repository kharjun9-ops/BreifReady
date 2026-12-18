import {expect,test} from '@playwright/test';

test('resolve conflict, review criteria, approve and return to draft after an edit',async({page,context})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/workspace');
  await page.getByLabel('Project request').fill('Create a website. Registration is mandatory. Allow guest checkout.');
  await page.getByRole('button',{name:'Analyse request'}).click();
  await page.getByRole('button',{name:'Approve',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Guest checkout and required registration'})).toBeVisible();
  await expect(page.getByRole('button',{name:/Approve revision/})).toBeDisabled();
  await page.getByRole('button',{name:/Registration is mandatory.*Review decision/}).click();
  await expect(page.getByText('Source matched',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Exclude from scope'}).click();
  await expect(page.getByRole('heading',{name:'Guest checkout and required registration'})).toHaveCount(0);
  await page.getByRole('textbox',{name:'Expected result',exact:true}).fill('A guest can finish checkout without making an account.');
  await page.getByRole('button',{name:'Confirm expected result'}).click();
  await expect(page.getByText('Reviewed',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Clarify',exact:true}).click();
  for(const prompt of ['What else should people be able to do?',
    'Are there any other pages or deliverables you need?', 'What else would you like this project to achieve?']){
    await expect(page.getByRole('heading',{name:prompt})).toBeVisible();
    await page.getByRole('button',{name:'Nothing else to add'}).click();
  }
  await page.getByRole('button',{name:'Approve',exact:true}).click();
  await page.getByText('Preview this revision').click();
  await expect(page.getByText('A guest can finish checkout without making an account.',{exact:false}).last()).toBeVisible();
  await page.getByLabel(/I reviewed the requirements/).check();
  await page.getByRole('button',{name:/Approve revision/}).click();
  await expect(page.getByText(/Revision \d+ approved on/)).toBeVisible();
  await page.reload();
  await page.getByRole('button',{name:'Export',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Approved brief'})).toBeVisible();
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  await page.getByRole('button',{name:'Copy',exact:true}).first().click();
  expect(await page.evaluate(()=>navigator.clipboard.readText())).toMatch(/^Approved revision /);
  await page.getByRole('button',{name:'Edit decisions'}).click();
  await page.getByRole('button',{name:'Add decision',exact:true}).click();
  await page.getByLabel('Field',{exact:true}).selectOption('Budget');
  await page.getByLabel('Decision or correction').fill('₹40,000');
  await page.getByRole('button',{name:'Save decision'}).click();
  await page.getByRole('button',{name:'Export',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Draft brief'})).toBeVisible();
  for(const name of ['Approve','Export']){
    await expect(page.getByRole('button',{name,exact:true})).not.toHaveAccessibleDescription('Complete');
  }
});

