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
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link',{name:'Skip to main content'})).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  await scan(page,'Intake');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await page.getByLabel('Project request').fill('Create a website. Require customer login. The design should be modern.');
  await page.getByRole('button',{name:'Analyse request'}).click();
  await expect(page.getByRole('heading',{name:'Requirement review'})).toBeVisible();
  await scan(page,'Evidence');
  const interview=page.getByRole('button',{name:'Grill Me',exact:true});
  await interview.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading',{name:/What else, if anything/})).toBeFocused();
  await scan(page,'Grill Me');

  for(const view of ['Visuals','Readiness','Estimate','Review','Handoff']){
    await page.getByRole('button',{name:view,exact:true}).click();
    await expect(page.getByRole('article',{name:view,exact:true})).toBeFocused();
    if(view==='Visuals')await expect(page.getByLabel('Minimalist',{exact:true})).toBeVisible();
    await scan(page,view);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth),view).toBeLessThanOrEqual(320);
  }
  await page.getByRole('link',{name:'Jump to original request and live scope'}).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#source-panel')).toBeFocused();
});

