import {expect,test} from '@playwright/test';
import {readFileSync} from 'node:fs';

test('reference selection and upload enter the handoff after design approval',async({page},testInfo)=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/workspace');
  await page.getByLabel('Project request').fill('Build a modern website quickly.');
  await page.getByRole('button',{name:'Analyse request'}).click();
  await page.getByRole('button',{name:'Design',exact:true}).click();
  await page.getByLabel('Minimalist',{exact:true}).check();
  await page.getByLabel('Corporate',{exact:true}).check();
  await page.getByLabel('Upload reference image').setInputFiles({
    name:'Client screenshot.png',mimeType:'image/png',buffer:readFileSync('public/references/minimalist.png')
  });
  await expect(page.getByLabel('Client screenshot.png',{exact:true})).toBeChecked();
  await page.getByRole('button',{name:'Save as inspiration'}).click();
  await expect(page.getByText('Visual references updated.')).toBeVisible();
  await page.reload();
  await page.getByRole('button',{name:'Design',exact:true}).click();
  await expect(page.getByLabel('Client screenshot.png',{exact:true})).toBeChecked();
  await page.getByLabel('Palette',{exact:true}).selectOption('navy');
  await page.getByLabel('Spacing detail').fill('Wide margins around the hero');
  await page.getByLabel('Build a modern website quickly.',{exact:true}).check();
  await page.getByRole('button',{name:'Confirm design details'}).click();
  await expect(page.getByText('Design approved',{exact:true})).toBeVisible();
  await page.locator('.reference-grid').first().screenshot({path:testInfo.outputPath('references-mobile.png')});
  await page.getByRole('button',{name:'Export',exact:true}).click();
  await expect(page.locator('pre').first()).toContainText('Wide margins around the hero');
  await expect(page.locator('pre').first()).toContainText('Client screenshot.png (Client upload)');
  await expect(page.locator('pre').nth(1)).not.toContainText('Corporate');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('microphone denial leaves the text intake usable',async({page})=>{
  await page.addInitScript(()=>{
    class DeniedSpeech {
      onerror?: (event:{error:string})=>void;
      start(){setTimeout(()=>this.onerror?.({error:'not-allowed'}),0)}
      abort(){}
    }
    Object.defineProperty(window,'SpeechRecognition',{value:DeniedSpeech});
  });
  await page.goto('/workspace');
  await page.getByText('Voice input',{exact:true}).click();
  await page.getByLabel('Allow browser speech processing').check();
  await page.getByRole('button',{name:'Push to talk'}).click();
  await expect(page.getByText(/Microphone permission was declined/)).toBeVisible();
  await page.getByLabel('Project request').fill('Create a website.');
  await page.getByRole('button',{name:'Analyse request'}).click();
  await expect(page.getByRole('heading',{name:'Original request'})).toBeVisible();
});

test('speech is opt-in, transcripts are editable, and the question plays on request',async({page})=>{
  await page.addInitScript(()=>{
    class SpeechMock {
      onstart?:()=>void;
      onend?:()=>void;
      onresult?:(event:unknown)=>void;
      start(){setTimeout(()=>this.onstart?.(),0)}
      stop(){
        setTimeout(()=>{
          this.onresult?.({results:[{0:{transcript:'Draft speech'},isFinal:true}]});
          this.onend?.();
        },0)
      }
      abort(){this.onend?.()}
    }
    Object.defineProperty(window,'SpeechRecognition',{value:SpeechMock});
    Object.defineProperty(window,'speechSynthesis',{value:{
      getVoices:()=>[],cancel:()=>{},
      speak:(spoken:SpeechSynthesisUtterance)=>{
        document.documentElement.dataset.spokenQuestion=spoken.text;
        spoken.onend?.(new Event('end') as SpeechSynthesisEvent);
      }
    }});
  });
  await page.goto('/workspace');
  await page.getByText('Voice input',{exact:true}).click();
  await expect(page.getByRole('button',{name:'Push to talk'})).toBeDisabled();
  await page.getByLabel('Allow browser speech processing').check();
  await page.getByRole('button',{name:'Push to talk'}).click();
  await expect(page.getByText('Recording · up to 30 seconds')).toBeVisible();
  await page.getByRole('button',{name:'Stop & review'}).click();
  await expect(page.getByLabel('Edit transcript')).toHaveValue('Draft speech');
  await page.getByLabel('Edit transcript').fill('Create a website. Require customer login.');
  await page.getByRole('button',{name:'Use transcript'}).click();
  await expect(page.getByLabel('Project request')).toHaveValue('Create a website. Require customer login.');
  await page.getByRole('button',{name:'Analyse request'}).click();
  await page.getByRole('button',{name:'Clarify',exact:true}).click();
  await page.getByRole('button',{name:'Read question aloud'}).click();
  await expect(page.locator('html')).toHaveAttribute('data-spoken-question','What else should people be able to do?');
  await page.getByText('Voice input',{exact:true}).click();
  await page.getByLabel('Allow browser speech processing').check();
  await page.getByRole('button',{name:'Push to talk'}).click();
  await expect(page.getByText('Recording · up to 30 seconds')).toBeVisible();
  await page.getByRole('button',{name:'Stop & review'}).click();
  await page.getByLabel('Edit transcript').fill('Clients can book an appointment.');
  await page.getByRole('button',{name:'Use transcript'}).click();
  await page.getByRole('button',{name:'Confirm answer'}).click();
  await page.getByRole('button',{name:'Review',exact:true}).click();
  await expect(page.locator(".requirements li").filter({hasText:"Clients can book an appointment"}).locator("summary")).toContainText("Reviewed answer transcript");
});

