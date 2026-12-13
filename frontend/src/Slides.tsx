import {useState} from 'react';
import type {Draft} from './main';
import './slides.css';

export type Slide = {
  name:string; theme:string; font:string; size:number; icons:boolean;
  ink:string; background:string; accent:string;
};
const presets = [
  ['Minimal','Quiet type and generous space','system-ui','#faf9f4','#203932','#27836d'],
  ['Luxury','Editorial serif and muted gold','Georgia','#211e20','#fff6e2','#deb776'],
  ['Tech','Dark grid with electric accents','monospace','#101936','#edf5ff','#57e1ff'],
  ['Corporate','Structured sections in cool blue','Arial','#edf4ff','#152b4c','#205bb9'],
  ['Creative','Bold color and playful shapes','Verdana','#fff1be','#331949','#af277f'],
].map(([theme,description,font,background,ink,accent])=>({
  description,style:{theme,font,background,ink,accent,size:theme==='Creative'?20:16,icons:true}
}));
const concepts:Record<string,string[]> = {
  "Minimal": [
    "Forma",
    "Room to breathe",
    "A quieter way to reconnect with the outdoors.",
    "Discover retreats"
  ],
  "Luxury": [
    "Maison Or",
    "The pearl edit",
    "Fine objects, shaped by hand in small editions.",
    "View collection"
  ],
  "Tech": [
    "Orbit / OS",
    "Ship at light speed",
    "Trace every release across a single connected network.",
    "Launch console"
  ],
  "Corporate": [
    "Northline",
    "Growth in focus",
    "Clear reporting for better investment decisions.",
    "See insights"
  ],
  "Creative": [
    "Pop House",
    "Make it loud",
    "Original identities for brands with a point of view.",
    "See the work"
  ]
};

const labels=['Home','About','Services','Gallery','Contact'];
const samples=[
  ['Welcome to our studio','Discover our work and the people behind it.','Explore'],
  ['Our story','Meet the team and see what inspires us.','Meet us'],
  ['What we do','Find the right service for your project.','View services'],
  ['Selected work','A collection of our recent projects.','View collection'],
  ['Get in touch','Tell us what you have in mind.','Send a message']
];

function pageCount(draft:Draft){
  const words=['one','two','three','four','five','six','seven','eight','nine','ten'];
  const source=draft.rows.filter(r=>r.field==='Deliverables'&&r.status==='Confirmed').map(r=>r.quote).reverse().join(' ');
  const count=source.toLowerCase().match(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)[ -]+pages?\b/)?.[1];
  return count?Math.min(30,Number(count)||words.indexOf(count)+1||1):1;
}

export function Slides({draft,pages,change}:{draft:Draft;pages:Slide[];change:(pages:Slide[])=>void}){
  const [selected,select]=useState(0);
  const index=Math.min(selected,Math.max(0,pages.length-1));
  const page=pages[index];
  const [brand,hero,intro,action]=concepts[page?.theme]??[];
  const [title,copy,cta]=page?.name==='Home'?[hero,intro,action]:samples[labels.indexOf(page?.name)]??[page?.name,'Sample content for this page.','Learn more'];
  function edit(values:Partial<Slide>){
    change(pages.map((p,i)=>i===index?{...p,...values}:p));
  }
  function choose(style:Omit<Slide,'name'>){
    if(page) edit(style);
    else change(Array.from({length:pageCount(draft)},(_,i)=>({...style,name:labels[i]??'Page '+(i+1)})));
  }
  return <div className="studio">
    <h3>Modern styles</h3>
    <p>{page?'Choose a style for this page. Switching resets its colors and type.':'Start with a style or add your own idea below. These examples use sample content.'}</p>
    <div className="presets">{presets.map(({description,style},i)=>
      <button type="button" key={style.theme} aria-pressed={page?.theme===style.theme} onClick={()=>choose(style)}>
        <span className="sample" aria-hidden="true" style={{backgroundColor:style.background,color:style.ink,fontFamily:style.font}}>
          <strong>{concepts[style.theme][1]}</strong>
          <img alt="" src={'/themes/'+style.theme+'.svg'}/>
        </span>
        <b>{'ABCDE'[i]} · {style.theme}</b><small>{description}</small>
      </button>)}</div>
    {page&&<>
      <h3>Page {index+1} of {pages.length}</h3>
      <div className="actions">{pages.map((p,i)=><button type="button" key={i} aria-pressed={i===index} onClick={()=>select(i)}>{i+1} · {p.name}</button>)}
      <button type="button" disabled={pages.length>=30} onClick={()=>{change([...pages,{...page,name:'Page '+(pages.length+1)}]);select(pages.length)}}>+ Add page</button></div>
      <div aria-label="Page preview" role="img" className={'mock '+page.theme} style={{backgroundColor:page.background,color:page.ink,fontFamily:page.font,fontSize:page.size}}>
        <div className="mast"><b>{page.icons&&'✦ '}{brand}</b><span>{page.name}</span></div>
        <div className="concept">
          <img alt="" src={'/themes/'+page.theme+'.svg'}/>
          <div className="story">
            {page.theme==='Tech'&&<small style={{color:page.accent}}>● SYSTEM ONLINE</small>}
            <div className="headline">{title}</div>
            <div>{copy}</div>
            <span className="sample-action" style={{borderColor:page.accent}}>{cta}{page.icons&&' ↗'}</span>
          </div>
        </div>
      </div>
      <h3>Customize {page.name}</h3>
      <div className="tools">
        <label>Page name<input required maxLength={60} value={page.name} onChange={e=>edit({name:e.target.value})}/></label>
        <div><label htmlFor="slide-font">Font</label><select id="slide-font" value={page.font} onChange={e=>edit({font:e.target.value})}>{['system-ui','Georgia','Arial','Verdana','Trebuchet MS','Courier New','serif','monospace'].map(f=><option key={f} style={{fontFamily:f}}>{f}</option>)}</select></div>
        <label>Font size · {page.size}px<input type="range" min="14" max="26" value={page.size} onChange={e=>edit({size:+e.target.value})}/></label>
        {(['ink','background','accent'] as const).map(k=><label key={k}>{k==='ink'?'Font color':k==='accent'?'Accent color':'Background'}<input type="color" value={page[k]} onChange={e=>edit({[k]:e.target.value})}/></label>)}
      </div>
      <label><input type="checkbox" checked={page.icons} onChange={e=>edit({icons:e.target.checked})}/> Show icons</label>
      <div className="actions">
        {pages.length>1&&<button type="button" onClick={()=>{if(confirm('Replace all page styles with this one?'))change(pages.map(p=>({...page,name:p.name})))}}>Apply style to all pages</button>}
        <button type="button" onClick={()=>{if(confirm('Remove this page design?')){change(pages.filter((_,i)=>i!==index));select(0)}}}>Remove page</button>
      </div>
    </>}
  </div>
}
