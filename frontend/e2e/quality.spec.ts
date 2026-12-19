import {test,expect,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.use({bypassCSP:true});
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const score=(page:Page)=>page.getByRole('button',{name:/Project completeness/});

async function start(page:Page,request='Create a website.'){
  await page.goto('/workspace');
  await page.getByLabel('Project request').fill(request);
  await page.getByRole('button',{name:/^Analyse request/}).click();
  await expect(score(page)).toBeVisible();
}

test('a mobile score shortcut opens the correct question and protects the answer',async({page},info)=>{
  await page.setViewportSize({width:360,height:840});
  await start(page);
  await score(page).click();
  const gap=page.locator('#score-details .line').filter({hasText:'Deadline'});
  await expect(gap).toContainText('first release');
  await expect(page.evaluate(()=>document.documentElement.scrollWidth)).resolves.toBeLessThanOrEqual(360);
  await gap.getByRole('button').click();
  await expect(page.locator('.answer')).toHaveAttribute('data-question','field-Deadline');
  const answer=page.locator('#interview-answer');
  await answer.fill('banana');
  await button(page,'Confirm answer').click();
  await expect(page.getByRole('alert')).toContainText('within two weeks');
  await expect(answer).toBeFocused();
  await expect(answer).toHaveValue('banana');
  await expect(page.locator('#source-panel')).toContainText('Saved revision 1');
  await page.locator('.answer').screenshot({path:info.outputPath('answer-guidance.png')});
  await answer.fill('31 February 2027');
  await button(page,'Confirm answer').click();
  await expect(page.getByRole('alert')).toContainText('date doesn’t exist');
  await expect(answer).toHaveValue('31 February 2027');
  await expect(answer).toBeFocused();
  await expect(page.locator('#source-panel')).toContainText('Saved revision 1');
  await answer.fill('Within three weeks');
  await button(page,'Confirm answer').click();
  await expect(page.locator('#source-panel')).toContainText('Saved revision 2');
  await score(page).click();
  await expect(gap).toContainText('10 / 10');
  await expect(gap.getByRole('button')).toHaveCount(0);
});

test('a pasted invalid deadline needs correction before entering the brief',async({page})=>{
  await start(page,'Create a website by February 29, 2027.');
  await button(page,'Export').click();
  const brief=page.locator('pre').first();
  await expect(brief).toContainText('Deadline: To be confirmed');
  await expect(brief).not.toContainText('February 29, 2027');
  await score(page).click();
  await page.locator('#score-details .line').filter({hasText:'Deadline'}).getByRole('button').click();
  await expect(page.locator('.answer .grill-hint')).toContainText('date doesn’t exist');
  const answer=page.locator('#interview-answer');
  await answer.fill('03/04/2028');
  await button(page,'Confirm answer').click();
  await expect(page.getByRole('alert')).toContainText('spell out the month');
  await answer.fill('February 29, 2028');
  await button(page,'Confirm answer').click();
  await expect(page.locator('#source-panel')).toContainText('Saved revision 2');
  await page.reload();
  await button(page,'Export').click();
  await expect(brief).toContainText('Deadline: February 29, 2028');
  await expect(page.locator('#source-panel blockquote')).toContainText('February 29, 2027');
});

test('a deadline conflict opens both saved dates and can be resolved without another answer',async({page})=>{
  await start(page,'Create a website. Due by 2027-05-01. Due by 2027-06-01.');
  await score(page).click();
  await page.locator('#score-details').getByRole('button',{name:'Compare decisions'}).click();
  const conflict=page.locator('#finding-limits-date');
  await expect(conflict).toBeFocused();
  await expect(conflict).toContainText('2027-06-01');
  await conflict.getByRole('button',{name:/2027-05-01/}).click();
  await button(page,'Exclude from scope').click();
  await expect(page.locator('#source-panel')).toContainText('Saved revision 2');
  await expect(conflict).toHaveCount(0);
  await expect(page.locator('#source-panel')).not.toContainText('Different deadlines');
});

test('a temporary deployment warns the client to download the brief',async({page})=>{
  await page.route('**/api/provider',route=>route.fulfill({json:{enabled:false,temporary_storage:true}}));
  await start(page);
  await expect(page.getByText(/This demo uses temporary storage/)).toBeVisible();
});

test('failed writes are not replayed and unsent replies and notes survive step changes',async({page})=>{
  let reads=0, writes=0;
  await page.route('**/api/draft',async route=>{
    if(route.request().method()==='GET'&&++reads===1)return route.fulfill({status:503,body:'temporarily unavailable'});
    await route.continue();
  });
  await start(page);
  expect(reads).toBe(2);
  await button(page,'Clarify').click();
  const input=page.locator('#interview-answer');
  await input.fill('Customers can track their orders');
  await page.getByLabel('Contact form',{exact:true}).check();
  await page.locator('.devnotes summary').first().click();
  await page.getByLabel('Clarify note').fill('Check the tracking provider');
  await button(page,'Export').click();
  await expect(page.locator('pre').first()).not.toContainText('tracking provider');
  await button(page,'Clarify').click();
  await expect(input).toHaveValue('Customers can track their orders');
  await expect(page.getByLabel('Contact form',{exact:true})).toBeChecked();
  await page.locator('.devnotes summary').first().click();
  await expect(page.getByLabel('Clarify note')).toHaveValue('Check the tracking provider');
  await page.route('**/api/scope',route=>++writes===1?route.abort():route.continue());
  await button(page,'Confirm answer').click();
  await expect(page.getByRole('alert')).toContainText('interrupted');
  await expect(input).toHaveValue('Customers can track their orders');
  await button(page,'Load latest revision').click();
  await expect(input).toHaveValue('Customers can track their orders');
  expect(writes).toBe(1);
  await button(page,'Confirm answer').click();
  await expect(page.locator('#source-panel')).toContainText('Saved revision 2');
  expect(writes).toBe(2);
});

test('changing steps protects unfinished decisions and effort settings',async({page})=>{
  await start(page);
  await button(page,'Add decision').click();
  const correction=page.getByLabel('Decision or correction');
  await correction.fill('Support a second language');
  page.once('dialog',dialog=>dialog.dismiss());
  await button(page,'Estimate').click();
  await expect(correction).toHaveValue('Support a second language');
  await button(page,'Cancel').click();
  await button(page,'Estimate').click();
  await page.getByText('Developer settings and priorities').click();
  const rate=page.getByLabel('Hourly rate',{exact:true});
  await rate.fill('650');
  page.once('dialog',dialog=>dialog.dismiss());
  await button(page,'Review').click();
  await expect(rate).toHaveValue('650');
  await button(page,'Save assumptions and recalculate').click();
  await expect(page.locator('#source-panel')).toContainText('Saved revision 2');
  await button(page,'Review').click();
  await expect(button(page,'Review')).toHaveAttribute('aria-current','step');
});

test('a lost success response cannot duplicate a saved reply',async({page})=>{
  await start(page);
  await button(page,'Clarify').click();
  await page.locator('#interview-answer').fill('Show the local branch directory');
  let writes=0;
  await page.route('**/api/scope',async route=>{
    writes++;
    const response=await route.fetch();
    expect(response.ok()).toBeTruthy();
    await route.abort();
  });
  await button(page,'Confirm answer').click();
  await expect(page.getByRole('alert')).toContainText('interrupted');
  await button(page,'Load latest revision').click();
  await expect(page.locator('.answer')).toHaveAttribute('data-question','field-Deliverables');
  await expect(page.locator('#interview-answer')).toHaveValue('');
  await expect(page.locator('#source-panel')).toContainText('Saved revision 2');
  await button(page,'Export').click();
  await expect(page.locator('pre').first()).toContainText('Show the local branch directory');
  expect(writes).toBe(1);
});

test('costs follow confirmed scope and the project budget stays separate',async({page},info)=>{
  await page.setViewportSize({width:1360,height:1000});
  await start(page,'Build a website. Add shopping cart. Include online payments. Our budget is ₹10,000.');
  await button(page,'Estimate').click();
  await expect(page.locator('.price-card')).toContainText('₹13,000 – ₹25,000');
  await expect(page.locator('.customer-budget')).toContainText('below the estimate');
  await page.getByText('See costs by item').click();
  const items=page.locator('.cost-details li');
  await expect(items).toHaveCount(3);
  await expect(items.first()).toContainText('online payments');
  await expect(items.first()).toContainText('₹6,000 – ₹12,000');
  await page.locator('.estimate-workspace').screenshot({path:info.outputPath('costs.png')});
  const scan=await new AxeBuilder({page}).include('.estimate-workspace').withTags(['wcag2a','wcag2aa']).analyze();
  expect(scan.violations.map(v=>v.id)).toEqual([]);
});

for(const [business,description,choice] of [
  ['clothing','Create a clothing website with booking.','Tailoring appointments'],
  ['restaurant','Create a restaurant website with booking.','Table reservation'],
  ['hospital','Create a hospital website with booking.','Doctor consultation'],
  ['portfolio','Create a photography portfolio website.','Project gallery'],
  ['business','Create a website for my business.','Contact form'],
]){
  test('guided discovery for '+business,async({page},info)=>{
    await start(page,description);
    await button(page,'Clarify').click();
    const option=page.locator('.answer').getByLabel(choice,{exact:true});
    await expect(option).toBeVisible();
    await option.check();
    if(business==='restaurant')await page.locator('.grill').screenshot({path:info.outputPath('restaurant-question.png')});
    await button(page,'Confirm answer').click();
    await expect(page.locator('#source-panel')).toContainText('Saved revision 2');
    await page.reload();
    await button(page,'Export').click();
    await expect(page.locator('pre').first()).toContainText(choice);
  });
}
