import {expect,test} from '@playwright/test';
import {execFileSync} from 'node:child_process';

test('approved briefs use the uploaded campaign in the layout and keep summary-only export available',async({page},info)=>{
  test.setTimeout(90000);
  const step=(name:string)=>page.getByRole('button',{name,exact:true});
  await page.goto('/workspace');
  await page.getByLabel('Project request').fill('Create a website. Require customer login.');
  await page.getByRole('button',{name:/Analyse request/}).click();
  await step('Clarify').click();
  for(let i=0;i<3;i++)await step('Nothing else to add').click();
  await step('Design').click();
  await page.locator('.presets button').first().click();
  await page.getByText('Your images and design settings').click();
  await page.getByLabel('Upload reference image').setInputFiles('public/references/minimalist.png');
  const campaign=page.getByRole('combobox',{name:'Campaign image'});
  await campaign.selectOption({label:'minimalist.png'});
  await expect(page.locator('.studio > .artwork .site-hero img')).toHaveAttribute('src',/^\/api\/visuals\/uploads\//);
  await step('Confirm design details').click();
  await expect(page.getByText('Design approved',{exact:true})).toBeVisible();
  await step('Approve').click();
  await step('Confirm expected result').click();
  await page.getByLabel(/I reviewed the requirements/).check();
  await page.getByRole('button',{name:/Approve project brief/}).click();
  await expect(page.getByText(/Revision \d+ approved on/)).toBeVisible();
  await page.reload();
  await step('Export').click();
  async function download(file:string){
    const ready=page.waitForEvent('download');
    await step('Download PDF').click();
    const pdf=await ready;
    expect(pdf.suggestedFilename()).toContain('BriefReady-approved-');
    await pdf.saveAs(file);
  }
  const full=info.outputPath('uploaded-design.pdf'),summary=info.outputPath('summary.pdf');
  await download(full);
  await page.getByLabel('Include detailed appendix').uncheck();
  await download(summary);
  execFileSync('python',['-c',`
import sys
from pypdf import PdfReader
full,summary=[PdfReader(path).pages for path in sys.argv[1:]]
assert len(summary)==1 and not summary[0].images
assert 'Client upload' in full[-1].extract_text()
assert len(full[-1].images)==1 and full[-1].images[0].image.width>=1400
assert all(not page.images for page in full[:-1])
`,full,summary]);
});

test('the appendix reproduces each confirmed design even when two pages share a photo',async({page},info)=>{
  test.setTimeout(90000);
  await page.setViewportSize({width:1400,height:1000});
  const step=(name:string)=>page.getByRole('button',{name,exact:true});
  await page.goto('/workspace');
  await page.getByLabel('Project request').fill('Create a clothing website.');
  await page.getByRole('button',{name:/Analyse request/}).click();
  await step('Design').click();
  await page.locator('.presets button').nth(1).click();
  const preview=page.locator('.studio > .artwork');
  await expect(preview).toContainText('VALE FORM');
  await expect(preview).toContainText('Quiet Confidence');
  await expect(preview).toHaveCSS('background-color','rgb(25, 21, 16)');
  const first=info.outputPath('home.png'),second=info.outputPath('shop.png');
  await preview.screenshot({path:first});
  await step('+ Add page').click();
  await page.getByLabel('Page name').fill('Shop & discover');
  await page.getByLabel('Button color').fill('#e5bc72');
  await page.getByRole('combobox',{name:'Navigation'}).first().selectOption('Compact');
  await preview.screenshot({path:second});
  await step('Confirm design details').click();
  await expect(page.getByText('Design approved',{exact:true})).toBeVisible();
  await page.reload();
  await step('Export').click();
  const file=info.outputPath('page-designs.pdf');
  const ready=page.waitForEvent('download');
  await step('Download PDF').click();
  const download=await ready;
  await download.saveAs(file);
  await expect(page.locator('.studio')).toHaveCount(0);
  // Compare the actual PDF pixels with the two editor previews. Tolerate
  // subpixel differences in font rasterisation and JPEG compression.
  execFileSync('python',['-c',`
import sys
from PIL import Image, ImageChops, ImageStat
from pypdf import PdfReader
pages=PdfReader(sys.argv[1]).pages
for number,(page,screen,name) in enumerate(zip(pages[-2:],sys.argv[2:],['Home','Shop & discover']),1):
    assert f'Design {number} of 2' in page.extract_text() and name in page.extract_text()
    assert len(page.images)==1
    actual=page.images[0].image.convert('RGB')
    expected=Image.open(screen).convert('RGB')
    assert actual.width>=1400 and abs(actual.width/actual.height-expected.width/expected.height)<0.04
    size=(350,300)
    diff=ImageChops.difference(actual.resize(size),expected.resize(size))
    assert max(ImageStat.Stat(diff).mean)<12, ImageStat.Stat(diff).mean
`,file,first,second]);
});
