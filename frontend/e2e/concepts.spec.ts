import {test,expect} from '@playwright/test';

for (const [request,collection] of [
  ['classy restaurant','restaurant'],['minimal clothing','fashion'],['luxury hotel','hotel'],
  ['professional healthcare','health'],['modern education','education'],['bold portfolio','portfolio']
]){
  test(request+' has distinct contextual designs',async({page},info)=>{
    await page.setViewportSize({width:1440,height:1060});
    await page.goto('/workspace');
    await page.getByLabel('Project request').fill('I need a '+request+' website.');
    await page.getByRole('button',{name:'Analyse request'}).click();
    await expect(page.locator('[aria-current=step]')).toHaveAccessibleName('Requirements');
    await page.getByRole('button',{name:'Design',exact:true}).click();
    const designs=page.locator('.presets .artwork');
    const seen=new Set<string>();
    for(let batch=0;batch<2;batch++){
      await expect(designs).toHaveCount(5);
      await expect.poll(()=>designs.evaluateAll(items=>items.every(el=>
        Array.from(el.querySelectorAll('img')).every(img=>img.naturalWidth>0)))).toBe(true);
      const styles=await designs.evaluateAll(els=>els.map(el=>({
        layout:el.className,nav:el.querySelector('.site-nav')?.className,
        type:getComputedStyle(el).fontFamily,palette:getComputedStyle(el).backgroundColor,
        src:el.querySelector('img')?.getAttribute('src')
      })));
      for(const key of ['layout','nav','type','palette'] as const)
        expect(new Set(styles.map(s=>s[key])).size).toBe(5);
      for(const style of styles){
        expect(style.src).toContain('/themes/'+collection+'-');
        expect(seen.has(style.layout)).toBe(false);
        seen.add(style.layout);
      }
      if(batch===0){
        await page.locator('.gallery').screenshot({path:info.outputPath(collection+'.png')});
        await page.getByText('Generate more design options').click();
      }
    }
  });
}

test('editing normalized wording preserves raw evidence and updates the brief',async({page})=>{
  await page.goto('/workspace');
  const raw='I need a website for my resturant business. So build my restauraant website. Our budget is ₹50,000.';
  await page.getByLabel('Project request').fill(raw);
  await page.getByRole('button',{name:'Analyse request'}).click();
  await page.getByText('Edit cleaned request').click();
  const text=page.getByRole('textbox',{name:'Cleaned request'});
  await expect(text).toHaveValue('I need a website for my restaurant business. Our budget is ₹50,000.');
  await text.fill('Create a classy restaurant website. Budget ₹40,000.');
  await page.getByText('Save and analyse').click();
  await page.getByText('View original request').click();
  await expect(page.getByText(raw,{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Design',exact:true}).click();
  await page.locator('.presets button').first().click();
  await page.getByRole('button',{name:'Confirm design details'}).click();
  await expect(page.getByText('Design approved',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Export',exact:true}).click();
  const brief=page.locator('pre').first();
  await expect(brief).toContainText('Luxury Fine Dining');
  await expect(brief).toContainText('₹40,000');
  await expect(brief).not.toContainText('₹50,000');
  await expect(page.locator('pre').nth(1)).not.toContainText('Book a table');
});
