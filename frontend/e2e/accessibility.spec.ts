import AxeBuilder from '@axe-core/playwright';
import {expect,test,type Page} from '@playwright/test';

async function scan(page:Page,view:string){
  const {violations}=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(violations.map(item=>({rule:item.id,nodes:item.nodes.map(node=>node.target)})),view).toEqual([]);
}

test.use({bypassCSP:true});

test('keyboard navigation and automated accessibility checks across the workflow',async({page})=>{
  test.setTimeout(90000);
  await page.setViewportSize({width:320,height:720});
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'From vague ideas to clear briefs.'})).toBeVisible();
  await scan(page,'Overview');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.goto('/workspace');
  await expect(page.getByLabel('Project request')).toBeVisible();
  const steps=page.getByRole('navigation',{name:'Project steps'});
  const current=steps.locator('[aria-current="step"]');
  await expect(steps.getByRole('button')).toHaveCount(7);
  await expect(current).toHaveAccessibleName('Describe');
  await expect(steps.getByRole('button',{name:'Export'})).toBeDisabled();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link',{name:'Skip to main content'})).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  await scan(page,'Intake');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await page.getByLabel('Project request').fill('Create a website. Require customer login. The design should be modern.');
  await page.getByRole('button',{name:'Analyse request'}).click();
  await expect(page.getByRole('heading',{name:'What we understood'})).toBeVisible();
  await expect(current).toHaveAccessibleName('Review');
  await expect(steps.getByRole('button',{name:'Describe'})).toHaveAccessibleDescription('Complete');
  const score=page.getByRole('button',{name:/Project completeness/});
  await score.click();
  await expect(page.locator('#score-details')).toContainText('How we’ll know it’s complete');
  await scan(page,'Review');
  await score.click();
  await steps.getByRole('button',{name:'Describe'}).click();
  await expect(page.locator('article blockquote')).toContainText('Create a website.');
  await page.getByRole('button',{name:'Review project details'}).click();
  const interview=page.getByRole('button',{name:'Clarify',exact:true});
  await interview.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading',{name:/What else, if anything/})).toBeFocused();
  await expect(current).toHaveAccessibleName('Clarify');
  await scan(page,'Clarify');

  for(const view of ['Design','Estimate','Approve','Export']){
    await page.getByRole('button',{name:view,exact:true}).click();
    await expect(page.getByRole('article',{name:view,exact:true})).toBeFocused();
    await expect(current).toHaveAccessibleName(view);
    if(view==='Design')await expect(page.getByLabel('Minimalist',{exact:true})).toBeVisible();
    await scan(page,view);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth),view).toBeLessThanOrEqual(320);
  }
  await page.getByRole('link',{name:'Jump to original request and project features'}).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#source-panel')).toBeFocused();
});

