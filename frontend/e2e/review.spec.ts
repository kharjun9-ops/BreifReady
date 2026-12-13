import {expect,test} from '@playwright/test';

test('resolve conflict, review criteria, approve and return to draft after an edit',async({page,context})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/workspace');
  await page.getByLabel('Project request').fill('Create a website. Registration is mandatory. Allow guest checkout.');
  await page.getByRole('button',{name:'Check my request'}).click();
  await page.getByRole('button',{name:'Approve brief',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Guest checkout and required registration'})).toBeVisible();
  await expect(page.getByRole('button',{name:/Approve version/})).toBeDisabled();
  await page.getByRole('button',{name:/Registration is mandatory.*Check this detail/}).click();
  await expect(page.getByText('Matches the original wording',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Leave out of the project'}).click();
  await expect(page.getByRole('heading',{name:'Guest checkout and required registration'})).toHaveCount(0);
  await page.getByRole('textbox',{name:'Expected result',exact:true}).fill('A guest can finish checkout without making an account.');
  await page.getByRole('button',{name:'Confirm expected result'}).click();
  await expect(page.getByText('Reviewed',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Questions',exact:true}).click();
  for(const name of ['What other features do you need?','Do you need any other pages, files or finished work?','Is there another goal you want to achieve?']){
    await expect(page.getByRole('heading',{name})).toBeVisible();
    await page.getByRole('button',{name:'Nothing else to add'}).click();
  }
  await page.getByRole('button',{name:'Approve brief',exact:true}).click();
  await page.getByText('Preview this version').click();
  await expect(page.getByText('A guest can finish checkout without making an account.',{exact:false}).last()).toBeVisible();
  await page.getByLabel(/I checked the request/).check();
  await page.getByRole('button',{name:/Approve version/}).click();
  await expect(page.getByText(/Version \d+ approved on/)).toBeVisible();
  await page.reload();
  await page.getByRole('button',{name:'Copy or save',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Approved brief'})).toBeVisible();
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  await page.getByRole('button',{name:'Copy',exact:true}).first().click();
  expect(await page.evaluate(()=>navigator.clipboard.readText())).toMatch(/^Approved version /);
  await page.getByRole('button',{name:'Edit details'}).click();
  await page.getByRole('button',{name:'Add a detail',exact:true}).click();
  await page.getByLabel('Topic',{exact:true}).selectOption('Budget');
  await page.getByLabel('What should the brief say?').fill('₹40,000');
  await page.getByRole('button',{name:'Save detail'}).click();
  await page.getByRole('button',{name:'Copy or save',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Draft brief'})).toBeVisible();
  for(const name of ['Approve brief','Copy or save']){
    await expect(page.getByRole('button',{name,exact:true})).not.toHaveAccessibleDescription('Complete');
  }
});

