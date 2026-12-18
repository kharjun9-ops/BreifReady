import React, {useCallback, useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import './style.css';
import {Scope, Scratchpad} from './Discovery';
import type {Change} from './Discovery';
import {Grill} from './Grill';
import type {Question,Turn} from './Grill';
import {Finder} from './Finder';
import type {FinderState,Suggestion} from './Finder';
import {EvidenceLink, Review} from './Review';
import type {Approval, Criterion, EvidenceCheck, Finding, ReviewAction} from './Review';
import {Visuals} from './Visuals';
import type {Direction} from './Visuals';
import {VoiceInput} from './Voice';
import {DownloadBrief, Estimates} from './Estimate';
import type {Estimate} from './Estimate';
import {Landing} from './Landing';
import {Progress, fieldLabel} from './Progress';
import {PendingDecisions} from './PendingDecisions';
import type {Destination} from './PendingDecisions';
import type {Step} from './Progress';
import {PixelRift} from './LandingEffects';

export type Row = {priority?:string; visual?:boolean; id:string; field:string; quote:string; start:number; end:number; source:string; status:string};
type Field = {name:string; status:string; weight:number; value:number};
export type Draft = {directions:{pages:string[];action:string;shelf:string;groups:string[][];collection:string;topic:string;style:string;names:string[]};interview:Question[]; finder:FinderState; suggestions:Suggestion[]; original:string; revision:number; rows:Row[]; fields:Field[];
  conversation:Turn[];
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
function App(){
  const [draft,setDraft]=useState<Draft|null>(null), [busy,setBusy]=useState(true), [ready,setReady]=useState(false);
  const [input,setInput]=useState(''), [notice,setNotice]=useState(''), [step,setStep]=useState<Step>('Review');
  const [jump,setJump]=useState<Destination|null>(null);
  const [showProject,setShowProject]=useState(false);
  const [exportedVersion,setExportedVersion]=useState<string|null>(null);
  const version=draft ? draft.revision+'-'+draft.approval.current : null;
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
    if(hasDraft&&jump){
      const section=jump.step==='Approve'?document.getElementById(jump.section):
        jump.step==='Review'?document.getElementById('decision'):document.getElementById('current-question');
      if(section){
        const control=section.querySelector('textarea')??section;
        control.focus({preventScroll:true});
        section.scrollIntoView({block:'center'});
        return;
      }
    }
    if(hasDraft&&!panel.current?.contains(document.activeElement))panel.current?.focus({preventScroll:true});
    if(hasDraft)window.scrollTo({top:0,behavior:'instant'});
  },[step,hasDraft,jump]);
  useEffect(()=>{if(failure)noticeBox.current?.focus()},[failure,notice]);
  async function save(method:string,body?:unknown,path='/api/draft'){
    setBusy(true);setNotice('');setFailure(false);
    try{
      if(path==='/api/draft'&&method==='POST')setStep('Review');
      setDraft(await api(method,body,path));setEditing(false);setActive(null);
      if(path.startsWith('/api/draft') && method==='DELETE'){
        setStep('Review');
        setJump(null);
        setExportedVersion(null);
        window.scrollTo({top:0,behavior:'instant'});
      }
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
  const saveAction = (kind:string,key:string,text='',choices:string[]=[],input_mode='text')=>
    save('POST',{kind,key,text,choices,input_mode,revision:draft?.revision,
      finder_version:draft?.finder.version},'/api/scope');
  const change:Change = async (...args)=>{
    await saveAction(...args);
  };
  const review:ReviewAction = async (kind,key='',text='',reviewed=false)=>{
    await save('POST',{kind,key,text,reviewed,revision:draft?.revision},'/api/review');
  };
  function navigate(next:Step,target:Destination|null=null){
    if(step==='Design' && next!==step && document.querySelector('.visual-save[data-dirty=true]') &&
      !window.confirm('Leave without saving your design changes?'))return;
    if(step==='Estimate' && next!==step && document.querySelector('.customer-budget form[data-dirty=true]') &&
      !window.confirm('Leave without saving your budget?'))return;
    setActive(null);
    setEditing(false);
    setShowProject(false);
    setJump(target);
    setStep(next);
    if(target?.step==='Review')editor(target.row,target.field);
  }
  function openDecision(target:Destination){
    const unsaved=panel.current?.querySelector<HTMLElement>('form[data-unsaved=true]');
    if(unsaved&&(target.step!==step||target.step==='Clarify'&&
      (unsaved.dataset.editing==='true'||unsaved.dataset.question!==target.question))&&
      !window.confirm('Leave this decision without saving your changes?'))return;
    navigate(target.step,target);
  }
  function openVisuals(){navigate('Design')}
  function editor(row?:Row,name?:string){
    if(row?.visual){openVisuals();return;}
    setNa(false);setActive(row??null);setField(row?.field??name??'Objective');setValue(row?.quote??'');
    setConfirmed(row?row.status==='Confirmed':true);setComplete(false);setEditing(true);
    window.setTimeout(()=>document.getElementById('decision')?.focus(),0);
  }
  async function copy(value:string,isBrief:boolean){
    setFailure(false);
    try{
      await navigator.clipboard.writeText(value);
      if(isBrief && draft)setExportedVersion(version);
      setNotice('Copied to clipboard.');
    }catch{setNotice('Clipboard unavailable. Select the output text and copy it manually.')}
  }
  const check=active&&draft?.evidence[active.id];
  const estimating=step==='Estimate'&&!editing;
  const span=active?.source==='original'&&check?.state!=='invalid'?active:null;
  const chars=Array.from(draft?.original??'');
  const handoff = draft?.approval.current && draft.approval.latest ? draft.approval.latest : draft;
  return <><a className="skip-link" href="#main-content">Skip to main content</a><header><a href="/" className="brand workspace-home" title="BriefReady overview"><b aria-hidden="true">B</b> BriefReady</a><span>Team TechChase</span></header><main id="main-content" tabIndex={-1}>
    <div ref={noticeBox} tabIndex={-1} className={'notice'+(failure?' notice-error':'')}>
      <div role={failure?'alert':'status'}>{notice}</div>
      {refresh&&<button type="button" disabled={busy} onClick={()=>void load()}>Load latest revision</button>}
    </div>
    {ready && draft && <Progress draft={draft} current={step}
      showGuide={!editing && !estimating && (!busy||step==='Clarify')} exported={!!version && version===exportedVersion} navigate={navigate}/>}
    {!ready?<section><h1>Opening workspace</h1><button disabled={busy} onClick={load}>Retry connection</button></section>:!draft?
    <section className="intake"><div className="intro"><h1>Start with the<br/><em>client’s words.</em></h1><p>Turn a project request into a draft brief, a deliverables checklist, and questions for your client.</p></div>
    <form onSubmit={e=>{e.preventDefault();void save('POST',{original:input,input_mode:intakeMode})}}>
    <div className="row"><label htmlFor="original">Project request</label><button type="button" className="link" disabled={!!input} onClick={()=>{setInput(example);setIntakeMode('text')}}>Use an example</button></div>
    <textarea id="original" required maxLength={12000} value={input} onChange={e=>setInput(e.target.value)} placeholder="Paste or type the client's original message…" rows={9}/>
    <VoiceInput id="request-transcript" disabled={busy} onUse={transcript=>{
      setInput(current=>[current.trim(),transcript].filter(Boolean).join('\n').slice(0,12000));
      setIntakeMode('voice');document.getElementById('original')?.focus();
    }}/>
    <div className="row"><small>{input.length.toLocaleString()} / 12,000</small><button className="primary" disabled={busy||!input.trim()}>Analyse request →</button></div><small>Local analysis · No external AI service</small></form></section>:
    <>{!estimating&&<a className="source-shortcut" href="#source-panel">{step==='Describe'?'Jump to your project features':'Jump to original request and project features'}</a>}
    <div className="workspace">
    <article id="workspace-panel" aria-label={step} ref={panel} tabIndex={-1}>{editing?<form onSubmit={e=>{e.preventDefault();void save('PATCH',{revision:draft.revision,field,text:value,confirmed,complete,not_applicable:na,row_id:active?.id})}}>
    <h2>Review decision</h2>{check&&<EvidenceLink check={check}/>}
    <label htmlFor="category">Field</label><select id="category" value={field} onChange={e=>{setField(e.target.value);setNa(false)}}>{[...draft.fields.map(f=>f.name),'Other'].map(x=><option key={x} value={x}>{fieldLabel(x)}</option>)}</select>
    <label htmlFor="decision">{na?"Why does this field not apply?":"Decision or correction"}</label><textarea id="decision" required value={value} maxLength={12000} onChange={e=>setValue(e.target.value)} rows={4}/>
    {!active && field!=="Other" && !draft.rows.some(r=>r.field===field) && !(field==="Acceptance criteria" && draft.criteria.length>0) &&
      <label><input type="checkbox" checked={na} onChange={e=>setNa(e.target.checked)}/> Field does not apply</label>}
    <label><input type="checkbox" disabled={na} checked={confirmed && !na} onChange={e=>setConfirmed(e.target.checked)}/> Confirm this wording</label>
    <label><input type="checkbox" checked={confirmed&&complete} disabled={!confirmed || na} onChange={e=>setComplete(e.target.checked)}/> I’ve added all the details for this topic</label>
    <div className="actions"><button disabled={busy||!value.trim()} className="primary">Save decision</button>
    {active&&active.status!=='Excluded'&&<button type="button" disabled={busy} onClick={()=>void change('priority',active.id,"Won't have")}>Exclude from scope</button>}
    <button type="button" onClick={()=>{setEditing(false);setActive(null)}}>Cancel</button></div></form>:
    step==='Describe'?<>
      <h2>Your original request</h2>
      <blockquote>{draft.original}</blockquote>
      <p>To correct a detail, select it in Review. Your original words stay here for reference.</p>
      <button className="primary" onClick={()=>navigate('Review')}>Review project details →</button>
    </>:step==='Estimate'?<Estimates key={draft.estimate.assumptions_version} draft={draft} busy={busy} navigate={navigate}
      toggle={option=>option.selected?change('remove',option.selected):change('add-feature',option.key)}
      saveBudget={(amount,currency)=>save('POST',{revision:draft.revision,amount,currency},'/api/budget')}
      onPriority={(id,priority)=>change('priority',id,priority)}
      save={data=>save('POST',{revision:draft.revision,...data},'/api/estimate')}/>:
    step==='Approve'?<Review draft={draft} busy={busy} review={review} edit={editor} estimate={()=>navigate('Estimate')}
      open={openDecision}/>:
    step==='Design'?<Visuals draft={draft} busy={busy}
      save={async (direction,confirm)=>{await save('POST',{...direction,confirm,revision:draft.revision},'/api/visuals')}}
      remove={id=>save('DELETE',undefined,'/api/visuals/uploads/'+id+'?revision='+draft.revision)}/>:
    step==='Clarify'?<Grill draft={draft} busy={busy} save={saveAction}
      requested={jump?.step==='Clarify'?jump:undefined}/>:step==='Review'?<>
    <div className="row"><h2>What we understood</h2><button onClick={()=>editor()}>Add decision</button></div>
    <p>Check the details below. You can correct any item before moving on to <b>Clarify</b>.</p>
    <Finder draft={draft} busy={busy} save={saveAction}/>
    {['Confirmed','Unclear','Missing'].map(status=><section key={status}><h3>{status}</h3>{status==='Missing'?draft.fields.filter(f=>f.status==='Missing').map(f=><button className="item" key={f.name} onClick={()=>editor(undefined,f.name)}>{fieldLabel(f.name)}<small> Add decision →</small></button>):
    draft.rows.filter(r=>r.status===status).map(r=><button className="item" key={r.id} onClick={()=>editor(r)}><b>{fieldLabel(r.field)}</b><span>{r.quote}</span><small>{draft.evidence[r.id]?.source} · Review →</small></button>)}
    {(status==='Missing'?!draft.fields.some(f=>f.status==='Missing'):!draft.rows.some(r=>r.status===status))&&<small>No items</small>}</section>)}
    <button className="primary continue-review" onClick={()=>navigate('Clarify')}>Clarify your idea →</button></>:
    <><h2>{draft.approval.current?'Approved brief':'Draft brief'}</h2>
    <p>Revision {draft.revision}{draft.blockers.length?' · Some details still need your input':''}</p>
    <div className="actions"><button onClick={()=>navigate('Review')}>Edit decisions</button><button onClick={()=>navigate('Approve')}>Check your requirements</button></div>
    <DownloadBrief draft={draft} onExport={()=>setExportedVersion(version)}/>
    {(['brief','checklist','questions'] as const).map((k,i)=><section key={k}><div className="row"><h3 id={'copy-'+k}>{['Project brief','Deliverables checklist','Client questions'][i]}</h3><button aria-describedby={'copy-'+k} disabled={!handoff?.[k]} onClick={()=>copy(k==='questions'?handoff![k]:[draft.approval.current?'Approved revision '+draft.revision:'Draft revision '+draft.revision,
      draft.blockers.length?'Blocking decisions: '+draft.blockers.join(', '):'',handoff![k]].filter(Boolean).join('\n\n'),k==='brief')}>Copy</button></div>
    <pre>{handoff?.[k]||'No pending questions.'}</pre></section>)}</>}</article>
    <aside id="source-panel" aria-labelledby={estimating?'project-toggle':'source-title'} tabIndex={-1}>
      {estimating&&<button type="button" id="project-toggle" aria-controls="project-details" aria-expanded={showProject}
        onClick={()=>setShowProject(!showProject)}>Project details and notes</button>}
      <div id="project-details" hidden={estimating&&!showProject}>
      <h2 id="source-title">{step==='Describe'?'Your draft':'Original request'}</h2>
      {(step!=='Describe'||editing)&&<blockquote>{span?<>{chars.slice(0,span.start).join('')}<mark>{chars.slice(span.start,span.end).join('')}</mark>{chars.slice(span.end).join('')}</>:draft.original}</blockquote>}
      <small>Saved revision {draft.revision} · {draft.approval.current?'Approved':'Draft'}</small>
      <PendingDecisions draft={draft} busy={busy||editing} open={openDecision}/>
      {provider&&<button disabled={busy} onClick={()=>{if(window.confirm("Send the original request to "+provider+" for suggested evidence? Review all returned items before confirming."))void save("POST",undefined,"/api/assist?revision="+draft.revision)}}>Request AI review</button>}
      <button className="link" disabled={busy} onClick={()=>{if(window.confirm('Delete this draft and all of its source records?')){setInput('');setIntakeMode('text');void save('DELETE',undefined,'/api/draft?revision='+draft.revision)}}}>Delete draft</button>
      <Scope draft={draft} busy={busy} change={change} edit={editor}/><Scratchpad/>
      </div>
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

