import {Slides,type Slide} from './Slides';
import {useEffect, useState} from 'react';
import type {Draft} from './main';
import './multimodal.css';

type Link = {url:string;label:string};
export type Direction = {
  slides?:Slide[]; assets:string[]; uploads:string[]; links:Link[]; palette:string; layout:string;
  attributes:Record<string,string>; replaces:string[]; approved:boolean; source:string|null;
};
type Catalogue = {
  assets:{id:string;name:string;description:string;tags:string[];provenance:string}[];
  palettes:{id:string;name:string;colors:string[]}[];
  layouts:Record<string,string>; attributes:string[]; max_upload_bytes:number; max_uploads:number;
};
type Upload = {id:string;label:string;width:number;height:number};

async function request<T>(url:string,options?:RequestInit):Promise<T>{
  const response=await fetch(url,options);
  if(!response.ok){
    const body=await response.json().catch(()=>({}));
    throw Error(typeof body.detail==='string'?body.detail:'Could not load or save the references. Try again.');
  }
  return response.json();
}

function changedSet(items:string[],key:string){
  return items.includes(key)?items.filter(id=>id!==key):[...items,key];
}

export function Visuals({draft,busy,save,remove}:{draft:Draft;busy:boolean;
  save:(direction:Direction,confirm:boolean)=>Promise<void>;remove:(id:string)=>Promise<boolean>}){
  const [direction,setDirection]=useState(draft.visuals);
  const [catalogue,setCatalogue]=useState<Catalogue|null>(null), [uploads,setUploads]=useState<Upload[]>([]);
  const [uploading,setUploading]=useState(false), [error,setError]=useState(''), [retry,setRetry]=useState(0);
  useEffect(()=>{setDirection(draft.visuals)},[draft.visuals]);
  useEffect(()=>{
    const controller=new AbortController();
    setError('');
    Promise.all([
      request<Catalogue>('/api/visuals/catalogue',{signal:controller.signal}),
      request<Upload[]>('/api/visuals/uploads',{signal:controller.signal}),
    ]).then(([available,images])=>{setCatalogue(available);setUploads(images)})
      .catch(e=>{if(!controller.signal.aborted)setError(e.message)});
    return ()=>controller.abort();
  },[retry]);

  const blockers=draft.rows.filter(r=>r.field==='Design'&&r.status==='Unclear');
  const canConfirm=Boolean(direction.slides?.length||direction.palette||direction.layout||Object.values(direction.attributes).some(text=>text.trim()));
  const dirty=JSON.stringify(direction)!==JSON.stringify(draft.visuals);
  const blocked=busy||uploading;

  function update<K extends keyof Direction>(key:K,value:Direction[K]){
    setDirection(previous=>({...previous,[key]:value}));
  }
  function editLink(index:number,key:keyof Link,value:string){
    update('links',direction.links.map((link,i)=>i===index?{...link,[key]:value}:link));
  }
  async function upload(file:File){
    if(!catalogue||blocked)return;
    if(file.size>catalogue.max_upload_bytes){setError('Choose an image of 4 MB or less.');return}
    setUploading(true);
    setError('');
    try{
      const item=await request<Upload>('/api/visuals/uploads?filename='+encodeURIComponent(file.name),{
        method:'POST',headers:{'X-BriefReady':'workspace','Content-Type':'application/octet-stream'},body:file
      });
      setUploads(previous=>[...previous,item]);
      setDirection(previous=>({...previous,uploads:[...previous.uploads,item.id]}));
    }catch(e){setError((e as Error).message)}
    finally{setUploading(false)}
  }
  async function erase(id:string){
    if(window.confirm('Permanently remove this uploaded reference image?')&&await remove(id)){
      setUploads(previous=>previous.filter(u=>u.id!==id));
      setDirection(previous=>({...previous,uploads:previous.uploads.filter(key=>key!==id)}));
    }
  }

  return <div className="visual-workspace">
    <div className="row"><h2>Choose your design</h2><span className="review-state">{draft.visuals.approved?'Design approved':'Design draft'}</span></div>
    <p>Try a modern style or use your own references. Save as inspiration to resume later, or confirm to include these choices in your brief.</p>
    {error&&<p className="block" role="alert">{error}</p>}
    {!catalogue?<button disabled={!error} onClick={()=>setRetry(i=>i+1)}>{error?'Retry reference library':'Loading references…'}</button>:
    <form onSubmit={e=>{e.preventDefault();void save(direction,true)}}>
      <fieldset className="visual-section" disabled={blocked}>
        <legend>Page designs</legend>
        <Slides draft={draft} pages={direction.slides??[]} change={pages=>update('slides',pages)}/>
      </fieldset>
      <fieldset className="visual-section" disabled={blocked}>
        <legend>Have a different look in mind?</legend>
        <label htmlFor="own-idea">Your slide idea</label>
        <textarea id="own-idea" rows={3} maxLength={600} value={direction.attributes.Imagery??''}
          placeholder="For example, use my product photo on the left and a handwritten headline on the right."
          onChange={e=>update('attributes',{...direction.attributes,Imagery:e.target.value})}/>
        <small>You can skip the five styles. Describe your idea here or attach a slide screenshot or a link below. Only confirmed details enter the brief.</small>
      </fieldset>
      <details open={!direction.slides?.length}><summary>Upload a slide, add a link or refine the design</summary>
      <fieldset className="visual-section" disabled={blocked}>
        <legend>Style references</legend>
        <div className="reference-grid">
          {catalogue.assets.map(asset=><label className="reference-card" key={asset.id}>
            <img src={'/references/'+asset.id+'.png'} alt={asset.description} width={640} height={380}/>
            <span><input type="checkbox" checked={direction.assets.includes(asset.id)}
              onChange={()=>update('assets',changedSet(direction.assets,asset.id))}/>{asset.name}</span>
          </label>)}
        </div>
      </fieldset>
      <fieldset className="visual-section" disabled={blocked}>
        <legend>Client references</legend>
        <small id="file-limits">PNG, JPEG, or WebP. Up to {catalogue.max_uploads} still images, 4 MB each. Attach screenshots you have permission to share.</small>
        <label htmlFor="reference-upload">Upload reference image</label>
        <input id="reference-upload" type="file" accept="image/png,image/jpeg,image/webp" aria-describedby="file-limits"
          disabled={uploads.length>=catalogue.max_uploads} onChange={e=>{
            const file=e.target.files?.[0];e.target.value='';if(file)void upload(file);
          }}/>
        {uploading&&<p role="status">Preparing image…</p>}
        {!!uploads.length&&<div className="reference-grid uploaded">
          {uploads.map(image=><div className="reference-card" key={image.id}>
            <label><img src={'/api/visuals/uploads/'+image.id} alt={'Client reference: '+image.label} width={image.width} height={image.height}/>
              <span><input type="checkbox" checked={direction.uploads.includes(image.id)}
                onChange={()=>update('uploads',changedSet(direction.uploads,image.id))}/>{image.label}</span>
            </label>
            <button type="button" className="link" aria-label={'Remove '+image.label} onClick={()=>void erase(image.id)}>Remove</button>
          </div>)}
        </div>}
        <div className="reference-links">
          {draft.visuals.links.length>0&&<div className="actions">
            {draft.visuals.links.map(link=><a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">{link.label} ↗</a>)}
          </div>}
          {direction.links.map((link,i)=><div className="reference-link" key={i}>
            <label>Reference link {i+1}<input type="url" value={link.url} maxLength={900} placeholder="https://example.com"
              onChange={e=>editLink(i,'url',e.target.value)}/></label>
            <label>Link label {i+1}<input type="text" value={link.label} maxLength={100} onChange={e=>editLink(i,'label',e.target.value)}/></label>
            <button type="button" className="link" onClick={()=>update('links',direction.links.filter((_,index)=>index!==i))}>Remove link</button>
          </div>)}
          <button type="button" disabled={direction.links.length>=5} onClick={()=>update('links',[...direction.links,{url:'',label:''}])}>Add reference link</button>
        </div>
      </fieldset>
      <fieldset className="visual-section" disabled={blocked}>
        <legend>Design details to carry forward</legend>
        <label htmlFor="visual-palette">Palette</label>
        <select id="visual-palette" value={direction.palette} onChange={e=>update('palette',e.target.value)}>
          <option value="">Decide later</option>
          {catalogue.palettes.map(palette=><option key={palette.id} value={palette.id}>{palette.name}</option>)}
        </select>
        {direction.palette&&<div className="palette-preview">
          {catalogue.palettes.find(p=>p.id===direction.palette)?.colors.map(color=>
            <span key={color}><i aria-hidden="true" style={{backgroundColor:color}}/>{color}</span>
          )}
        </div>}
        <label htmlFor="visual-layout">Layout</label>
        <select id="visual-layout" value={direction.layout} onChange={e=>update('layout',e.target.value)}>
          <option value="">Decide later</option>
          {Object.entries(catalogue.layouts).map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select>
        <p>What specifically should the team use from the references?</p>
        <div className="attribute-list">
          {catalogue.attributes.filter(a=>a!=='Imagery').map(attribute=><label key={attribute}>{attribute} detail
            <input type="text" value={direction.attributes[attribute]??''} maxLength={600}
              onChange={e=>update('attributes',{...direction.attributes,[attribute]:e.target.value})}/></label>)}
        </div>
      </fieldset></details>
      <fieldset disabled={blocked} hidden={!blockers.length}>
        {!!blockers.length&&<div className="visual-replacements"><h3>Which open decisions does this answer?</h3>
          {blockers.map(row=><label key={row.id}><input type="checkbox" checked={direction.replaces.includes(row.id)}
            onChange={()=>update('replaces',changedSet(direction.replaces,row.id))}/> {draft.evidence[row.id]?.context?.trim()||row.quote}</label>)}
        </div>}
      </fieldset>
      <div className="visual-save" data-dirty={dirty}>
        {dirty&&<p role="status">Your changes are ready to save.</p>}
        <p>Reference images stay as inspiration. The brief records the details you confirm.</p>
        <div className="actions">
          <button type="button" disabled={blocked||(!dirty&&!draft.visuals.approved)}
            onClick={()=>{if(!draft.visuals.approved||window.confirm('Return the approved visual direction to a draft?'))void save(direction,false)}}>Save as inspiration</button>
          <button className="primary" disabled={blocked||!canConfirm||(!dirty&&draft.visuals.approved)}>Confirm design details</button>
        </div>
      </div>
    </form>}
  </div>
}

