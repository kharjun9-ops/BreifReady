import {expect,test} from '@playwright/test';

test('pending items open their exact question or approval field',async({page},info)=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/workspace');
  await page.getByLabel('Project request').fill('Create a website. Accept online payments. Require customer login.');
  await page.getByRole('button',{name:'Analyse request'}).click();
  await page.getByRole('button',{name:'Clarify',exact:true}).click();
  const sidebar=page.locator('aside .pending-decisions');
  const jump=(name:RegExp)=>page.locator('.pending-decisions').getByRole('button',{name});
  await jump(/Objective.*Clarify/).click();
  await expect(page.getByRole('heading',{name:'What else would you like this project to achieve?'})).toBeFocused();
  await page.getByRole('button',{name:'Nothing else to add'}).click();
  await expect(page.getByRole('heading',{name:/Which payment methods/})).toBeVisible();
  await page.getByRole('button',{name:'Decide later'}).click();
  await expect(page.getByRole('heading',{name:'Questions for later'})).toBeVisible();
  await jump(/Payment methods.*Clarify/).click();
  await expect(page.getByRole('heading',{name:/Which payment methods/})).toBeFocused();
  await expect(page.getByText(/Saved revision 3/)).toBeVisible();
  await page.getByLabel('UPI',{exact:true}).check();
  await page.getByRole('button',{name:'Confirm answer',exact:true}).click();
  for(const name of [/Features.*Clarify/,/Deliverables.*Clarify/]){
    await jump(name).click();
    await page.getByRole('button',{name:'Nothing else to add'}).click();
  }
  await expect(sidebar).toContainText('Pending approval decisions');
  await sidebar.screenshot({path:info.outputPath('approval-links.png')});
  await jump(/Payment provider.*Approve/).press('Enter');
  const provider=page.locator('.review-item').filter({hasText:'Payment provider'}).getByRole('textbox');
  await expect(provider).toBeFocused();
  await expect(provider).toBeInViewport();
  await provider.fill('Use the existing provider.');
  await page.locator('.final-review .pending-decisions').getByRole('button',{name:/Order and payment flow/}).click();
  await expect(page.locator('.review-item').filter({hasText:'Order and payment flow'}).getByRole('textbox')).toBeFocused();
  await expect(provider).toHaveValue('Use the existing provider.');
  await jump(/Payment data handling/).click();
  await expect(page.locator('.review-item').filter({hasText:'Payment data handling'}).getByRole('textbox')).toBeFocused();
  await jump(/Check how each feature should work/).click();
  const results=page.getByRole('textbox',{name:'Expected result',exact:true});
  await expect(results.first()).toBeFocused();
  await page.getByRole('button',{name:'Confirm expected result'}).first().click();
  await expect(page.getByText('Reviewed',{exact:true})).toBeVisible();
  await jump(/Check how each feature should work/).click();
  await expect(results.nth(1)).toBeFocused();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('resolve conflict, review criteria, approve and return to draft after an edit',async({page,context})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/workspace');
  await page.getByLabel('Project request').fill('Create a website. Registration is mandatory. Allow guest checkout.');
  await page.getByRole('button',{name:'Analyse request'}).click();
  await page.getByRole('button',{name:'Approve',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Guest checkout and required registration'})).toBeVisible();
  await expect(page.getByRole('button',{name:/Approve project brief/})).toBeDisabled();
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
  await page.getByRole('button',{name:/Approve project brief/}).click();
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
  let release!:()=>void;
  const saving=new Promise<void>(resolve=>{release=resolve});
  await page.route('**/api/draft',async route=>{
    if(route.request().method()==='PATCH')await saving;
    await route.continue();
  });
  await page.getByRole('button',{name:'Save decision'}).click();
  try{
    await expect(page.getByRole('button',{name:'Export',exact:true})).toBeDisabled();
  }finally{release()}
  await page.getByRole('button',{name:'Export',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Draft brief'})).toBeVisible();
  await expect(page.locator('pre').first()).toContainText('₹40,000');
  for(const name of ['Approve','Export']){
    await expect(page.getByRole('button',{name,exact:true})).not.toHaveAccessibleDescription('Complete');
  }
});

