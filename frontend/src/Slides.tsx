import {useRef,useState} from 'react';
import type {Draft} from './main';
import './slides.css';
import {Artwork,preset,symbols} from './slideArt';

export type Slide = {
  name:string; theme:string; artwork?:string; icon?:string; font:string; size:number; icons:boolean;
  ink:string; background:string; accent:string;
};
const labels=['Home','About','Services','Gallery','Contact'];
function pageCount(draft:Draft){
  const words=['one','two','three','four','five','six','seven','eight','nine','ten'];
  const source=draft.rows.filter(r=>r.field==='Deliverables'&&r.status==='Confirmed').map(r=>r.quote).reverse().join(' ');
  const count=source.toLowerCase().match(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)[ -]+pages?\b/)?.[1];
  return count?Math.min(30,Number(count)||words.indexOf(count)+1||1):1;
}

export function Slides({draft,pages,change}:{draft:Draft;pages:Slide[];change:(pages:Slide[])=>void}){
  const editor=useRef<HTMLHeadingElement>(null);
  const [selected,select]=useState(0);
  const index=Math.min(selected,Math.max(0,pages.length-1));
  const page=pages[index];
  const [batch,setBatch]=useState<number|null>(null);
  const offset=batch??(Number(page?.artwork?.split('-')[1])>=5?5:0);
  const choices=Array.from({length:5},(_,i)=>preset(draft.directions,offset+i));
  function edit(values:Partial<Slide>){
    change(pages.map((p,i)=>i===index?{...p,...values}:p));
  }
  function choose(style:Omit<Slide,'name'>){
    requestAnimationFrame(()=>editor.current?.focus());
    if(page) edit(style);
    else change(Array.from({length:pageCount(draft)},(_,i)=>({...style,name:labels[i]??'Page '+(i+1)})));
  }
  return <div className="studio">
    <h3>Choose a style · {draft.directions.topic}</h3>
    <p>{page?'Choosing another style resets this page only.':'Pick a starting point for all pages. You can edit each one separately.'}</p>
    <label>Slide style
      <select value={choices.find(c=>c.artwork===page?.artwork)?.artwork??''}
        onChange={e=>choose(choices.find(c=>c.artwork===e.target.value)!)}>
        <option disabled value="">Choose a direction</option>
        {choices.map((c,i)=><option key={c.artwork} value={c.artwork}>{'ABCDE'[i]} · {c.theme}</option>)}
      </select>
    </label>
    <div className="gallery"><div className="presets">{choices.map((style,i)=>
      <button type="button" key={style.artwork} aria-pressed={page?.artwork===style.artwork} onClick={()=>choose(style)}>
        <Artwork slide={{...style,name:'Home'}}/>
        <b>{'ABCDE'[i]} · {style.theme}{page?.artwork===style.artwork?' ✓':''}</b>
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
      <button type="button" onClick={()=>setBatch(offset?0:5)}>{offset?'First five styles':'Show five more'}</button>
    </div>
    {page&&<>
      <h3 tabIndex={-1} ref={editor}>Page {index+1} of {pages.length}</h3>
      <div className="actions">{pages.map((p,i)=><button type="button" key={i} aria-pressed={i===index} onClick={()=>{select(i);setBatch(null)}}>{i+1} · {p.name}</button>)}
      <button type="button" disabled={pages.length>=30} onClick={()=>{change([...pages,{...page,name:'Page '+(pages.length+1)}]);select(pages.length)}}>+ Add page</button></div>
      <h3>Customize · {page.theme}</h3>
      <Artwork slide={page} preview/>
      <div className="tools">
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
        {pages.length>1&&<button type="button" onClick={()=>{if(confirm('Replace all page styles with this one?'))change(pages.map(p=>({...page,name:p.name})))}}>Apply style to all pages</button>}
        <button type="button" onClick={()=>{if(confirm('Remove this page design?')){change(pages.filter((_,i)=>i!==index));select(0)}}}>Remove page</button>
      </div>
    </>}
  </div>
}
