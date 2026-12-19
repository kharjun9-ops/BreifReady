import {useRef,useState} from 'react';
import type {Draft} from './main';
import './slides.css';
import {Artwork,preset,symbols,contrast} from './slideArt';

export type Slide = {
  name:string; theme:string; variation?:number; artwork?:string; icon?:string; font:string; size:number; icons:boolean;
  weight?:number; composition?:string; shape?:string; navigation?:string;
  photo?:number|null; upload?:string; button?:string;
  ink:string; background:string; accent:string;
};
const settings={
  composition:['Layout','Split','Reverse','Full','Editorial','Play'],
  navigation:['Navigation','Classic','Centered','Compact'],
  shape:['Button style','Square','Pill','Outline']
};
function pageCount(draft:Draft){
  const words=['one','two','three','four','five','six','seven','eight','nine','ten'];
  const source=draft.rows.filter(r=>r.field==='Deliverables'&&r.status==='Confirmed').map(r=>r.quote).reverse().join(' ');
  const count=source.toLowerCase().match(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)[ -]+pages?\b/)?.[1];
  return count?Math.min(30,Number(count)||words.indexOf(count)+1||1):1;
}

export function Slides({draft,pages,change,uploads}:{uploads:{id:string;label:string}[];draft:Draft;pages:Slide[];change:(pages:Slide[])=>void}){
  const labels=draft.directions.pages;
  const editor=useRef<HTMLHeadingElement>(null);
  const [selected,select]=useState(0);
  const index=Math.min(selected,Math.max(0,pages.length-1));
  const page=pages[index];
  const [batch,setBatch]=useState<number|null>(null);
  const round=batch??(2*(page?.variation??0))+(Number(page?.artwork?.split('-')[1])>=5?1:0);
  const offset=round%2*5;
  const matchesPage=Math.floor(round/2)===(page?.variation??0);
  const order=draft.directions.collection==='fashion'?[0,2,1,4,3]:[0,1,2,3,4];
  // Saved fifth choices remain available in the editor.
  const picked=Number(page?.artwork?.split('-')[1])-offset;
  if(matchesPage&&picked===order[4])order[3]=picked;
  const choices=order.slice(0,4).map(i=>preset(draft.directions,offset+i,Math.floor(round/2)));
  function edit(values:Partial<Slide>){
    change(pages.map((p,i)=>i===index?{...p,...values}:p));
  }
  function choose(style:Omit<Slide,'name'>){
    requestAnimationFrame(()=>editor.current?.focus());
    if(page) edit(style);
    else change(Array.from({length:pageCount(draft)},(_,i)=>({...style,photo:(style.photo!+i)%(draft.directions.collection==='fashion'?20:10),name:labels[i]??'Page '+(i+1)})));
  }
  return <div className="studio">
    <h3>Choose a style · {draft.directions.topic}</h3>
    <p>{page?'Choosing another style resets this page only.':'Pick a starting point for all pages. You can edit each one separately.'}</p>
    {draft.directions.collection==='studio'&&<p>These designs use sample art. Add your own inspiration and choose it under Campaign image.</p>}
    <label>Slide style
      <select value={matchesPage&&choices.some(c=>c.artwork===page?.artwork)?page?.artwork??'':''}
        onChange={e=>choose(choices.find(c=>c.artwork===e.target.value)!)}>
        <option disabled value="">Choose a direction</option>
        {choices.map((c,i)=><option key={c.artwork} value={c.artwork}>{'ABCDE'[i]} · {c.theme}</option>)}
      </select>
    </label>
    <div className="gallery"><div className="presets">{choices.map((style,i)=>
      <button type="button" key={style.artwork} aria-pressed={matchesPage&&page?.artwork===style.artwork} onClick={()=>choose(style)}>
        <Artwork context={draft.directions} slide={{...style,name:'Home'}}/>
        <b>{'ABCDE'[i]} · {style.theme}{matchesPage&&page?.artwork===style.artwork?' ✓':''}</b>
      </button>)}</div>
      <button className="inspire" type="button" onClick={()=>{
        const input=document.getElementById('reference-upload');
        const details=input?.closest('details');
        if(details)details.open=true;
        input?.click();
        input?.focus();
      }}><span aria-hidden="true">＋</span>Add your own inspiration</button>
    </div>
    <div className="actions">
      <button type="button" onClick={()=>setBatch((round+1)%40)}>Generate 4 more</button>
      {round>0&&<button type="button" onClick={()=>setBatch(round-1)}>Previous four</button>}
      <small role="status">Set {round+1} · Local image library</small>
    </div>
    {page&&<>
      <h3 tabIndex={-1} ref={editor}>Page {index+1} of {pages.length}</h3>
      <div className="actions">{pages.map((p,i)=><button type="button" key={i} aria-pressed={i===index} onClick={()=>{select(i);setBatch(null)}}>{i+1} · {p.name}</button>)}
      <button type="button" disabled={pages.length>=30} onClick={()=>{change([...pages,{...page,name:'Page '+(pages.length+1)}]);select(pages.length)}}>+ Add page</button></div>
      <h3>Customize · {page.theme}</h3>
      <Artwork context={draft.directions} slide={page} preview/>
      {(contrast(page.ink,page.background)<4.5||contrast(page.accent,page.background)<4.5||contrast(page.button||page.accent,page.background)<3)&&
        <p role="status">Low contrast. Try a lighter text, button or accent on dark backgrounds, or a darker one on light backgrounds.</p>}
      <div className="tools">
        <label>Campaign image<select value={page.upload||String(page.photo??page.artwork?.split('-')[1]??0)}
          onChange={e=>edit(e.target.value.length>2?{upload:e.target.value}:{upload:'',photo:Number(e.target.value)})}>
          {uploads.map(u=><option key={u.id} value={u.id}>{u.label}</option>)}
          {Array.from({length:page.artwork?.startsWith('fashion-')?20:10},(_,i)=><option key={i} value={i}>Photo {i+1}</option>)}
        </select></label>
        <label>Font weight<select value={page.weight??600} onChange={e=>edit({weight:Number(e.target.value)})}>
          {[400,500,600,700,800,900].map(w=><option key={w}>{w}</option>)}
        </select></label>
        {Object.entries(settings).map(([key,[label,...values]])=><label key={key}>{label}
          <select value={page[key as keyof typeof settings]??values[0]} onChange={e=>edit({[key]:e.target.value})}>
            {values.map(v=><option key={v}>{v}</option>)}
          </select></label>)}
        <label>Button color<input type="color" value={page.button||page.accent} onChange={e=>edit({button:e.target.value})}/></label>
        <label>Page name<input required maxLength={60} value={page.name} onChange={e=>edit({name:e.target.value})}/></label>
        <div><label htmlFor="slide-font">Font</label><select id="slide-font" value={page.font} onChange={e=>edit({font:e.target.value})}>{['system-ui','Georgia','Arial','Verdana','Trebuchet MS','Courier New','serif','monospace'].map(f=><option key={f} style={{fontFamily:f}}>{f}</option>)}</select></div>
        <label>Font size · {page.size}px<input type="range" min="14" max="26" value={page.size} onChange={e=>edit({size:+e.target.value})}/></label>
        <label>Icon<select disabled={!page.icons} value={page.icon??'Spark'} onChange={e=>edit({icon:e.target.value})}>
          {Object.entries(symbols).map(([name,glyph])=><option key={name} value={name}>{glyph} {name}</option>)}
        </select></label>
        {(['background','ink','accent'] as const).map(k=><label key={k}>{k==='ink'?'Text color':k==='accent'?'Accent color':'Background'}<input type="color" value={page[k]} onChange={e=>edit({[k]:e.target.value})}/></label>)}
      </div>
      <label><input type="checkbox" checked={page.icons} onChange={e=>edit({icons:e.target.checked})}/> Show icons</label>
      <div className="actions">
        {pages.length>1&&<button type="button" onClick={()=>{if(confirm('Apply these styles to every page and keep individual images?'))change(pages.map(p=>({...page,name:p.name,photo:p.photo,upload:p.upload})))}}>Apply style to all pages</button>}
        <button type="button" onClick={()=>{if(confirm('Remove this page design?')){change(pages.filter((_,i)=>i!==index));select(0)}}}>Remove page</button>
      </div>
    </>}
  </div>
}
