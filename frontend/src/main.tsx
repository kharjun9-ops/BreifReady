import React, {useCallback, useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import './style.css';
import {Grill, Scope, Scratchpad} from './Discovery';
import type {Change,Question,Suggestion} from './Discovery';
import {EvidenceLink, Review} from './Review';
import type {Approval, Criterion, EvidenceCheck, Finding, ReviewAction} from './Review';
import {Visuals} from './Visuals';
import type {Direction} from './Visuals';
import {VoiceInput} from './Voice';
import {DownloadBrief, Estimates} from './Estimate';
import type {Estimate} from './Estimate';
import {Landing} from './Landing';
import {PixelRift} from './LandingEffects';

export type Row = {priority?:string; visual?:boolean; id:string; field:string; quote:string; start:number; end:number; source:string; status:string};
type Field = {name:string; status:string; weight:number; value:number};
export type Draft = {interview:Question[]; suggestions:Suggestion[]; original:string; revision:number; rows:Row[]; fields:Field[];
  blockers:string[]; score:number|null; brief:string; checklist:string; questions:string;
  evidence:Record<string,EvidenceCheck>; validation:Finding[]; criteria:Criterion[]; approval:Approval;
  conflict_resolutions:{title:string;source:string;revision:number}[]; sources:{id:string;text:string}[];
  visuals:Direction; estimate:Estimate};
const example = 'I need a website for my clothing business. Customers must be able to log in. The design should be modern. Our budget is ₹50,000.';
class RequestError extends Error {
  constructor(message:string, readonly status:number){super(message)}
}
async function api(method:string, body?:unknown, path='/api/draft') {
  const controller=new AbortController();
  const timeout=window.setTimeout(()=>controller.abort(),30000);
  try{
    const res=await fetch(path,{method,headers:{'Content-Type':'application/json','X-BriefReady':'workspace'},
      body:JSON.stringify(body),signal:controller.signal});
    if(method==='GET'&&res.status===404)return null;
    if(!res.ok){
      const error=await res.json().catch(()=>({}));
      throw new RequestError(typeof error.detail==='string'?error.detail:'Check your entries and try again.',res.status);
    }
    return res.status===204?null:await res.json() as Draft;
  }catch(error){
    if(error instanceof RequestError)throw error;
    throw new RequestError(controller.signal.aborted?'The connection timed out. Reload the latest draft before trying again.':
      'The workspace connection was interrupted. Try again.',0);
  }finally{window.clearTimeout(timeout)}
}
const steps = [
  ['Evidence','Check the extracted details. Select any item to correct it.'],
  ['Grill Me','Answer one question at a time. Defer anything you need to check.'],
  ['Visuals','Choose a style, customize each page and save your choices.'],
  ['Readiness','Check which decisions still need your input.'],
  ['Estimate','Review the scope and add rates if you need a cost estimate.'],
  ['Review','Resolve blockers and check the brief before approving.'],
  ['Handoff','Copy your brief or download a PDF to share.']
];
function App(){
  const [draft,setDraft]=useState<Draft|null>(null), [busy,setBusy]=useState(true), [ready,setReady]=useState(false);
  const [input,setInput]=useState(''), [notice,setNotice]=useState(''), [tab,setTab]=useState('Evidence');
  const step=steps.findIndex(([name])=>name===tab);
  function navigate(name:string){
    if(tab==='Visuals' && name!==tab && document.querySelector('.visual-save[data-dirty=true]') &&
      !window.confirm('Leave without saving your design changes?'))return;
    setTab(name);setEditing(false);setActive(null);
  }
  const [provider,setProvider]=useState('');
  const [refresh,setRefresh]=useState(false);
  const [failure,setFailure]=useState(false);
  const panel=useRef<HTMLElement>(null), noticeBox=useRef<HTMLDivElement>(null);
  const hasDraft=Boolean(draft);
  const [intakeMode,setIntakeMode]=useState<'text'|'voice'>('text');
  const [na,setNa]=useState(false);
  const [active,setActive]=useState<Row|null>(null), [editing,setEditing]=useState(false);
  const [field,setField]=useState('Objective'), [value,setValue]=useState(''), [confirmed,setConfirmed]=useState(true), [complete,setComplete]=useState(false);
  async function load(){
    setBusy(true);
    try{
      setDraft(await api('GET'));setReady(true);setNotice('');setFailure(false);setRefresh(false);
      setEditing(false);setActive(null);
    }catch{setFailure(true);setNotice('Could not open your workspace. Check the connection and try again.')}
    finally{setBusy(false)}
  }
  useEffect(()=>{void load();void fetch('/api/provider').then(r=>r.json()).then(p=>setProvider(p.enabled?p.host:'')).catch(()=>{})},[]);
  useEffect(()=>{
    if(hasDraft&&!panel.current?.contains(document.activeElement))panel.current?.focus({preventScroll:true});
  },[tab,hasDraft]);
  useEffect(()=>{if(failure)noticeBox.current?.focus()},[failure,notice]);
  async function save(method:string,body?:unknown,path='/api/draft'){
    setBusy(true);setNotice('');setFailure(false);
    try{
      if(path==='/api/draft'&&method==='POST')setTab('Evidence');
      setDraft(await api(method,body,path));setEditing(false);setActive(null);
      setRefresh(false);
      setNotice(path.startsWith('/api/visuals')?'Visual references updated.':method==='DELETE'?'Draft deleted.':'Draft saved.');
      return true;
    }
    catch(e){
      setNotice((e as Error).message);setFailure(true);
      setRefresh(e instanceof RequestError&&(e.status===409||e.status===0));
      return false;
    }finally{setBusy(false)}
  }
  const change:Change = async (kind,key,text='',choices=[],complete=false,input_mode='text')=>{
    await save('POST',{kind,key,text,choices,complete,input_mode,revision:draft?.revision},'/api/scope');
  };
  const review:ReviewAction = async (kind,key='',text='',reviewed=false)=>{
    await save('POST',{kind,key,text,reviewed,revision:draft?.revision},'/api/review');
  };
  function openVisuals(){
    setActive(null);setEditing(false);setTab('Visuals');
  }
  function editor(row?:Row,name?:string){
    if(row?.visual){openVisuals();return;}
    setNa(false);setActive(row??null);setField(row?.field??name??'Objective');setValue(row?.quote??'');
    setConfirmed(row?row.status==='Confirmed':true);setComplete(false);setEditing(true);
    window.setTimeout(()=>document.getElementById('decision')?.focus(),0);
  }
  async function copy(value:string){setFailure(false);try{await navigator.clipboard.writeText(value);setNotice('Copied to clipboard.')}catch{setNotice('Clipboard unavailable. Select the output text and copy it manually.')}}
  const check=active&&draft?.evidence[active.id];
  const span=active?.source==='original'&&check?.state!=='invalid'?active:null;
  const chars=Array.from(draft?.original??'');
  const handoff = draft?.approval.current && draft.approval.latest ? draft.approval.latest : draft;
  return <><a className="skip-link" href="#main-content">Skip to main content</a><header><a href="/" className="brand workspace-home" title="BriefReady overview"><b aria-hidden="true">B</b> BriefReady</a><span>Team TechChase</span></header><main id="main-content" tabIndex={-1}>
    <div ref={noticeBox} tabIndex={-1} className={'notice'+(failure?' notice-error':'')}>
      <div role={failure?'alert':'status'}>{notice}</div>
      {refresh&&<button type="button" disabled={busy} onClick={()=>void load()}>Load latest revision</button>}
    </div>
    {!ready?<section><h1>Opening workspace</h1><button disabled={busy} onClick={load}>Retry connection</button></section>:!draft?
    <section className="intake"><div className="intro"><small>Step 1 of 8 · Describe your project</small><h1>Start with the<br/><em>client’s words.</em></h1><p>Turn a project request into a draft brief, a deliverables checklist, and questions for your client.</p></div>
    <form onSubmit={e=>{e.preventDefault();void save('POST',{original:input,input_mode:intakeMode})}}>
    <div className="row"><label htmlFor="original">Project request</label><button type="button" className="link" disabled={!!input} onClick={()=>{setInput(example);setIntakeMode('text')}}>Use an example</button></div>
    <textarea id="original" required maxLength={12000} value={input} onChange={e=>setInput(e.target.value)} placeholder="Paste or type the client's original message…" rows={9}/>
    <VoiceInput id="request-transcript" disabled={busy} onUse={transcript=>{
      setInput(current=>[current.trim(),transcript].filter(Boolean).join('\n').slice(0,12000));
      setIntakeMode('voice');document.getElementById('original')?.focus();
    }}/>
    <div className="row"><small>{input.length.toLocaleString()} / 12,000</small><button className="primary" disabled={busy||!input.trim()}>Analyse request →</button></div><small>Local analysis · No external AI service</small></form></section>:
    <><div className="row title"><div><small>Discovery workspace</small><h1>Project brief</h1></div><div><strong>{draft.score===null?"Unscored":draft.score+"%"}</strong><small> completeness</small></div></div>
    {!editing&&<div className="guide"><div><b>Step {step+2} of {steps.length+1} · {tab}</b><div>{steps[step][1]}</div></div>
      {steps[step+1]&&<button className="primary" disabled={busy} onClick={()=>navigate(steps[step+1][0])}>Next · {steps[step+1][0]} →</button>}
    </div>}
    <nav aria-label="Workspace views">{steps.map(([t])=><button key={t} aria-controls="workspace-panel" aria-current={t===tab?'page':undefined} onClick={()=>navigate(t)}>{t}</button>)}</nav>
    <a className="source-shortcut" href="#source-panel">Jump to original request and live scope</a>
    <div className="workspace">
    <article id="workspace-panel" aria-label={tab} ref={panel} tabIndex={-1}>{editing?<form onSubmit={e=>{e.preventDefault();void save('PATCH',{revision:draft.revision,field,text:value,confirmed,complete,not_applicable:na,row_id:active?.id})}}>
    <h2>Review decision</h2>{check&&<EvidenceLink check={check}/>}
    <label htmlFor="category">Field</label><select id="category" value={field} onChange={e=>{setField(e.target.value);setNa(false)}}>{[...draft.fields.map(f=>f.name),'Other'].map(x=><option key={x}>{x}</option>)}</select>
    <label htmlFor="decision">{na?"Why does this field not apply?":"Decision or correction"}</label><textarea id="decision" required value={value} maxLength={12000} onChange={e=>setValue(e.target.value)} rows={4}/>
    {!active && field!=="Other" && !draft.rows.some(r=>r.field===field) && !(field==="Acceptance criteria" && draft.criteria.length>0) &&
      <label><input type="checkbox" checked={na} onChange={e=>setNa(e.target.checked)}/> Field does not apply</label>}
    <label><input type="checkbox" disabled={na} checked={confirmed && !na} onChange={e=>setConfirmed(e.target.checked)}/> Confirm this wording</label>
    <label><input type="checkbox" checked={confirmed&&complete} disabled={!confirmed || na} onChange={e=>setComplete(e.target.checked)}/> This field is fully specified</label>
    <div className="actions"><button disabled={busy||!value.trim()} className="primary">Save decision</button>
    {active&&active.status!=='Excluded'&&<button type="button" disabled={busy} onClick={()=>void change('priority',active.id,"Won't have")}>Exclude from scope</button>}
    <button type="button" onClick={()=>{setEditing(false);setActive(null)}}>Cancel</button></div></form>:
    tab==='Estimate'?<Estimates key={draft.revision} estimate={draft.estimate} busy={busy}
      save={data=>save('POST',{revision:draft.revision,...data},'/api/estimate')}/>:
    tab==='Review'?<Review draft={draft} busy={busy} review={review} edit={editor} estimate={()=>setTab('Estimate')}
      grill={()=>setTab('Grill Me')}/>:
    tab==='Visuals'?<Visuals draft={draft} busy={busy}
      save={async (direction,confirm)=>{await save('POST',{...direction,confirm,revision:draft.revision},'/api/visuals')}}
      remove={id=>save('DELETE',undefined,'/api/visuals/uploads/'+id+'?revision='+draft.revision)}/>:
    tab==='Grill Me'?<Grill draft={draft} busy={busy} change={change} visuals={openVisuals}/>:tab==='Evidence'?<><div className="row"><h2>Requirement review</h2><button onClick={()=>editor()}>Add decision</button></div>
    {['Confirmed','Unclear','Missing'].map(status=><section key={status}><h3>{status}</h3>{status==='Missing'?draft.fields.filter(f=>f.status==='Missing').map(f=><button className="item" key={f.name} onClick={()=>editor(undefined,f.name)}>{f.name}<small> Add decision →</small></button>):
    draft.rows.filter(r=>r.status===status).map(r=><button className="item" key={r.id} onClick={()=>editor(r)}><b>{r.field}</b><span>{r.quote}</span><small>{draft.evidence[r.id]?.source} · Review →</small></button>)}
    {(status==='Missing'?!draft.fields.some(f=>f.status==='Missing'):!draft.rows.some(r=>r.status===status))&&<small>No items</small>}</section>)}</>:
    tab==='Readiness'?<><h2>Completeness breakdown</h2><p>Evidence earns partial credit. Review and mark a field fully specified for full credit.</p>{draft.fields.map(f=><div className="line" key={f.name}><span>{f.name}<small>{f.status}</small></span><b>{f.status==="Not applicable"?"Excluded from score":(f.weight*f.value)+" / "+f.weight}</b></div>)}</>:
    <><h2>{draft.approval.current?'Approved handoff':'Draft handoff'}</h2>
    <p>Revision {draft.revision}{draft.blockers.length?' · Blocking decisions remain':''}</p>
    <div className="actions"><button onClick={()=>setTab('Evidence')}>Edit decisions</button><button onClick={()=>setTab('Review')}>Open scope review</button></div>
    <DownloadBrief draft={draft}/>
    {(['brief','checklist','questions'] as const).map((k,i)=><section key={k}><div className="row"><h3 id={'copy-'+k}>{['Project brief','Deliverables checklist','Client questions'][i]}</h3><button aria-describedby={'copy-'+k} disabled={!handoff?.[k]} onClick={()=>copy(k==='questions'?handoff![k]:[draft.approval.current?'Approved revision '+draft.revision:'Draft revision '+draft.revision,
      draft.blockers.length?'Blocking decisions: '+draft.blockers.join(', '):'',handoff![k]].filter(Boolean).join('\n\n'))}>Copy</button></div>
    <pre>{handoff?.[k]||'No pending questions.'}</pre></section>)}</>}</article>
    <aside id="source-panel" aria-labelledby="source-title" tabIndex={-1}>
      <h2 id="source-title">Original request</h2><blockquote>{span?<>{chars.slice(0,span.start).join('')}<mark>{chars.slice(span.start,span.end).join('')}</mark>{chars.slice(span.end).join('')}</>:draft.original}</blockquote>
      <small>Saved revision {draft.revision} · {draft.approval.current?'Approved':'Draft'}</small>
      {draft.blockers.length>0&&<p className="block"><b>Needs clarification</b><br/>{draft.blockers.join(', ')}</p>}
      {provider&&<button disabled={busy} onClick={()=>{if(window.confirm("Send the original request to "+provider+" for suggested evidence? Review all returned items before confirming."))void save("POST",undefined,"/api/assist?revision="+draft.revision)}}>Request AI review</button>}
      <button className="link" disabled={busy} onClick={()=>{if(window.confirm('Delete this draft and all of its source records?')){setInput('');setIntakeMode('text');void save('DELETE',undefined,'/api/draft?revision='+draft.revision)}}}>Delete draft</button>
      <Scope draft={draft} busy={busy} change={change} edit={editor}/><Scratchpad/>
    </aside></div></>}
  </main></>
}
function onWorkspacePath(){
  return location.pathname==='/workspace'||location.pathname==='/workspace/';
}

function BriefReady(){
  const [workspace,setWorkspace]=useState(onWorkspacePath);
  const [transition,setTransition]=useState(false);
  const entering=useRef(false);
  const busy=useRef(false);
  const openWorkspace=useCallback(()=>{
    if(!onWorkspacePath())history.pushState(null,'','/workspace');
    window.scrollTo({top:0,behavior:'instant'});
    setWorkspace(true);
  },[]);
  const endTransition=useCallback(()=>{busy.current=false;setTransition(false)},[]);

  useEffect(()=>{
    function onPop(){
      busy.current=false;
      entering.current=false;
      setTransition(false);
      setWorkspace(onWorkspacePath());
    }
    window.addEventListener('popstate',onPop);
    return ()=>window.removeEventListener('popstate',onPop);
  },[]);
  useEffect(()=>{
    document.title=workspace?'BriefReady · Discovery workspace':'BriefReady · From vague ideas to clear briefs';
    if(workspace&&!transition&&entering.current){
      entering.current=false;
      document.getElementById('main-content')?.focus({preventScroll:true});
    }
  },[workspace,transition]);

  function enter(event:React.MouseEvent<HTMLAnchorElement>){
    if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
    event.preventDefault();
    if(busy.current)return;
    entering.current=true;
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){
      openWorkspace();
      return;
    }
    busy.current=true;
    setTransition(true);
  }
  return <>
    {workspace?<App/>:<Landing onEnter={enter}/>}
    {transition&&<PixelRift swap={openWorkspace} finish={endTransition}/>}
  </>;
}

createRoot(document.getElementById('root')!).render(<BriefReady/>);

