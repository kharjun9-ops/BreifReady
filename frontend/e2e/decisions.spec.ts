import {test,expect} from '@playwright/test';

test('notes survive navigation and review changes update the scope',async({page})=>{
  await page.goto('/workspace');
  await page.getByLabel('Project request').fill('Jewellery. Build a website. Build a website on jewellery.');
  await page.getByLabel(/Note for the developer/).fill('Use gold accents');
  await page.getByRole('button',{name:'Analyse request'}).click();
  await page.getByRole('button',{name:'Review',exact:true}).click();
  await expect(page.locator('.decisions>details')).toHaveCount(5);
  await page.locator('.devnotes summary').first().click();
  await expect(page.locator('.devnotes')).toContainText('Use gold accents');
  await page.locator('.decisions summary').first().click();
  const option=page.getByRole('checkbox',{name:/jewellery business/});
  await expect(option).toBeChecked();
  await option.click();
  await expect(page.locator('.decisions details[open] li small')).toHaveText('Excluded');
  await option.click();
  await expect(option).toBeChecked();
  await page.getByRole('button',{name:'Export',exact:true}).click();
  await expect(page.locator('pre').first()).toContainText('Use gold accents');
});

for(const width of [1360,360]){
  test('the developer note sits outside the main panels at '+width,async({page},info)=>{
    await page.setViewportSize({width,height:960});
    await page.goto('/workspace');
    const note=page.getByRole('textbox',{name:/Note for the developer/});
    async function checkPosition(selector:string){
      await expect(note).toBeVisible();
      await expect(page.getByText(/Additional notes for the developer/)).toHaveCount(0);
      const box=await note.boundingBox(), panel=await page.locator(selector).boundingBox();
      if(width>760)expect(box!.x+box!.width).toBeLessThan(panel!.x);
      else expect(box!.y).toBeGreaterThan(panel!.y+panel!.height);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    await checkPosition('.intake > form');
    await page.screenshot({path:info.outputPath('note-intake-'+width+'.png'),fullPage:true});
    await note.fill('Use the supplied logo');
    await page.getByLabel('Project request').fill('Create a website for a restaurant.');
    await page.getByRole('button',{name:/Analyse request/}).click();
    await expect(page.getByRole('heading',{name:'What we understood'})).toBeVisible();
    await checkPosition('#workspace-panel');
    await page.screenshot({path:info.outputPath('note-requirements-'+width+'.png'),fullPage:true});
    await note.fill('Menus will arrive on Friday');
    await page.getByRole('button',{name:'Save note',exact:true}).click();
    await expect(page.locator('#source-panel')).toContainText('Saved revision 2');
    await page.reload();
    await expect(note).toHaveValue('Menus will arrive on Friday');
    await page.getByRole('button',{name:'Describe',exact:true}).click();
    await expect(note).toHaveValue('Use the supplied logo');
    await checkPosition('#workspace-panel');
    await page.getByRole('button',{name:'Export',exact:true}).click();
    await expect(page.locator('pre').first()).toContainText('Menus will arrive on Friday');
    await expect(page.locator('pre').first()).toContainText('Use the supplied logo');
  });
}
