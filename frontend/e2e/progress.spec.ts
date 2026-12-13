import {expect,test} from '@playwright/test';

test('only finished steps get ticks and changes reopen the steps that need attention',async({page,context})=>{
  await page.goto('/workspace');
  const steps=page.getByRole('navigation',{name:'Project steps'});
  const step=(name:string)=>steps.getByRole('button',{name,exact:true});
  const ticks=steps.locator('.step-marker svg');
  const panel=page.getByRole('article');
  await page.getByLabel('Project request').fill('Create a website. Require customer login.');
  await expect(page.locator('.progress')).toHaveCount(0);
  await page.getByRole('button',{name:'Check my request'}).click();
  await expect(steps.locator('.step-marker')).toHaveText(['1','2','3','4','5','6','7']);
  await expect(step('Your details')).toHaveAttribute('aria-current','step');
  await expect(page.getByText('Step 1 of 7', {exact:false})).toBeVisible();
  await expect(page.getByText('0 of 7 steps complete')).toBeVisible();
  await step('Copy or save').click();
  await expect(ticks).toHaveCount(0);
  await expect(step('Copy or save')).toHaveAttribute('aria-current','step');
  await step('Your details').click();
  await expect(page.locator('#source-panel blockquote')).toContainText('Create a website.');

  await step('Questions').click();
  for(let i=0;i<3;i++)await page.getByRole('button',{name:'Nothing else to add'}).click();
  await expect(step('Your details')).toHaveAccessibleDescription('Complete');
  await page.getByRole('button',{name:'Decide later'}).click();
  await expect(page.getByRole('heading',{name:'Questions for later'})).toBeVisible();
  await expect(step('Questions')).not.toHaveAccessibleDescription('Complete');
  await page.getByRole('button',{name:'Next · Design ideas'}).click();
  await page.getByLabel('Color scheme',{exact:true}).selectOption('linen');
  await page.getByRole('button',{name:'Save for later'}).click();
  await expect(page.getByText('Design saved.')).toBeVisible();
  await expect(step('Design ideas')).not.toHaveAccessibleDescription('Complete');
  await page.getByRole('button',{name:'Confirm design details'}).click();
  await expect(step('Design ideas')).toHaveAccessibleDescription('Complete');
  await page.getByRole('button',{name:'Next · What’s left'}).click();
  await expect(panel).toHaveAccessibleName('What’s left');
  await expect(panel).not.toContainText(/Acceptance criteria|Technical constraints|Deliverables/);

  for(const [topic,answer] of [
    ['Who it’s for','Returning customers'],['Budget','₹50,000'],['Deadline','1 May 2027'],
    ['Who provides the content','Our team supplies photos and text.'],['Tools and systems to use','Use existing hosting.']
  ]){
    await panel.getByRole('button',{name:topic+' Add missing details'}).click();
    await expect(page.getByLabel('Topic',{exact:true}).locator('option:checked')).toHaveText(topic);
    await page.getByLabel('What should the brief say?').fill(answer);
    await page.getByLabel('I’ve added all the details for this topic').check();
    await page.getByRole('button',{name:'Save detail'}).click();
  }
  await panel.getByRole('button',{name:/Check expected results/}).click();
  await page.getByRole('button',{name:'Confirm expected result'}).click();
  await expect(step('What’s left')).toHaveAccessibleDescription('Complete');
  await expect(step('Questions')).toHaveAccessibleDescription('Complete');
  await expect(ticks).toHaveCount(4);

  await step('Cost & time').click();
  await page.getByLabel('Hourly rate',{exact:true}).fill('500');
  await page.getByLabel('Hours available per week').fill('20');
  await page.getByRole('button',{name:'Save and update estimate'}).click();
  await expect(ticks).toHaveCount(5);
  await step('Approve brief').click();
  await page.getByLabel(/I checked the request/).check();
  await page.getByRole('button',{name:/Approve version/}).click();
  await expect(ticks).toHaveCount(6);
  await step('Copy or save').click();
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  await page.getByRole('button',{name:'Copy',exact:true}).first().click();
  await expect(ticks).toHaveCount(7);
  await expect(page.getByText('7 of 7 steps complete')).toBeVisible();

  await step('Cost & time').click();
  await page.getByLabel('Hourly rate',{exact:true}).fill('600');
  await page.getByRole('button',{name:'Save and update estimate'}).click();
  await expect(ticks).toHaveCount(5);
  await expect(step('Approve brief').locator('.step-marker')).toHaveText('6');
  await expect(step('Copy or save').locator('.step-marker')).toHaveText('7');
});
