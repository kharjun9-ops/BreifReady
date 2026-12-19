import {PixelRift} from './LandingEffects';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import './style.css';
import {Scope, Scratchpad} from './Discovery';
import type {Change} from './Discovery';
import {Grill} from './Grill';
import type {Question,Turn,ReplyBuffer} from './Grill';
import {Notes, Decisions, SideNote} from './Decisions';
import {Requirements} from './Requirements';
import type {FinderState,Suggestion} from './Finder';
import {EvidenceLink, Review, ExpectedResults} from './Review';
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

import './polish.css';

export type Row = {site_goal?:boolean;review_group?:number;origin_text?:string;suggestion?:string;priority?:string; visual?:boolean; id:string; field:string; quote:string; start:number; end:number; source:string; status:string};
type Field = {name:string; status:string; weight:number; value:number};
export type Draft = {decision_log?:{id:string;text:string;included:boolean;revision:number}[];developer_notes?:Record<string,string>;dismissed_labels?:Record<string,string>;directions:{pages:string[];action:string;shelf:string;groups:string[][];collection:string;topic:string;style:string;names:string[]};interview:Question[]; finder:FinderState; suggestions:Suggestion[]; cleaned?:string; original:string; revision:number; rows:Row[]; fields:Field[];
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
  const [buffer,setBuffer]=useState<ReplyBuffer>({replies:{}});
  const [noteDrafts,setNoteDrafts]=useState<Partial<Record<Step,string>>>({});
  const [replyError,setReplyError]=useState('');
  const [offline,setOffline]=useState(!navigator.onLine);
  function clearDraftInputs(){
    setBuffer({replies:{}});setNoteDrafts({});setReplyError('');setRequestEdit(null);
  }
  useEffect(()=>{
    function connectionChanged(){setOffline(!navigator.onLine)}
    window.addEventListener('offline',connectionChanged);
    window.addEventListener('online',connectionChanged);
    return ()=>{
      window.removeEventListener('offline',connectionChanged);
      window.removeEventListener('online',connectionChanged);
    };
  },[]);
  const [note,setNote]=useState('');
  const [input,setInput]=useState(''), [notice,setNotice]=useState(''), [step,setStep]=useState<Step>('Requirements');
  const [jump,setJump]=useState<Destination|null>(null);
  const [showProject,setShowProject]=useState(false);
  const [exportedVersion,setExportedVersion]=useState<string|null>(null);
  const version=draft ? draft.revision+'-'+draft.approval.current : null;
  const [provider,setProvider]=useState('');
  const [temporary,setTemporary]=useState(false);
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
      // Retry a transient read once. Never replay writes after an uncertain response.
      const latest=await api('GET').catch(async error=>{
        if(!(error instanceof RequestError)||![0,502,503,504].includes(error.status))throw error;
        await new Promise(resolve=>setTimeout(resolve,400));
        return api('GET');
      });
      if(!latest||latest.original!==draft?.original)clearDraftInputs();
      setDraft(latest);setReady(true);setNotice('');setFailure(false);setRefresh(false);
      setEditing(false);setActive(null);
    }catch{setFailure(true);setRefresh(ready);setNotice('Could not open your workspace. Check the connection and try again.')}
    finally{setBusy(false)}
  }
  useEffect(()=>{
    void load();
    void fetch('/api/provider').then(r=>r.json()).then(p=>{
      setProvider(p.enabled?p.host:'');
      setTemporary(Boolean(p.temporary_storage));
    }).catch(()=>{});
  },[]);
  useEffect(()=>{
    if(hasDraft&&jump){
      const section=jump.step==='Approve'?document.getElementById(jump.section):
        jump.step==='Requirements'?document.getElementById('decision'):document.getElementById('current-question');
      if(section){
        if(section instanceof HTMLDetailsElement)section.open=true;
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
    setBusy(true);setNotice('');setFailure(false);setReplyError('');
    try{
      if(path==='/api/draft'&&method==='POST')setStep('Requirements');
      setDraft(await api(method,body,path));setEditing(false);setActive(null);
      if(path.startsWith('/api/draft') && method==='DELETE'){
        clearDraftInputs();
        setStep('Requirements');
        setJump(null);
        setExportedVersion(null);
        setNote("");setInput("");
        window.scrollTo({top:0,behavior:'instant'});
      }
      setRefresh(false);
      setNotice(path.startsWith('/api/visuals')?'Visual references updated.':method==='DELETE'?'Draft deleted.':'Draft saved.');
      return true;
    }
    catch(e){
      if(e instanceof RequestError&&e.status===422&&path==='/api/scope'&&step==='Clarify'&&
         ['answer','edit-answer'].includes((body as {kind:string}).kind)){
        setReplyError(e.message);
        requestAnimationFrame(()=>document.getElementById('interview-answer')?.focus());
        return false;
      }
      setNotice((e as Error).message);setFailure(true);
      setRefresh(e instanceof RequestError&&[0,409,502,503,504].includes(e.status));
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
    return save('POST',{kind,key,text,reviewed,revision:draft?.revision},'/api/review');
  };
  function navigate(next:Step,target:Destination|null=null){
    if((editing||step!==next)&&panel.current?.querySelector('form[data-unsaved=true]:not(.answer)')&&
      !window.confirm('Leave this step and discard your unsaved changes?'))return;
    if(step==='Design' && next!==step && document.querySelector('.visual-save[data-dirty=true]') &&
      !window.confirm('Leave without saving your design changes?'))return;
    if(step==='Estimate' && next!==step && document.querySelector('.customer-budget form[data-dirty=true]') &&
      !window.confirm('Leave without saving your budget?'))return;
    setReplyError('');
    setActive(null);
    setEditing(false);
    setShowProject(false);
    setJump(target);
    setStep(next);
    if(target?.step==='Requirements')editor(target.row,target.field);
  }
  function openDecision(target:Destination){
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
  const decisionChanged=value!==(active?.quote??'') || na || complete ||
    confirmed!==(active?active.status==='Confirmed':true) || (!!active&&field!==active.field);
  const estimating=step==='Estimate'&&!editing;
  const span=active?.source==='original'&&check?.state!=='invalid'?active:null;
  const requestText=draft?.cleaned??draft?.original??'';
  const chars=Array.from(requestText);
  const [requestEdit,setRequestEdit]=useState<string|null>(null);
  const handoff = draft?.approval.current && draft.approval.latest ? draft.approval.latest : draft;
  const noteInSidebar=step==='Describe'||step==='Requirements';
  const developerNotes=draft&&!editing&&<Notes key={step} step={step} sidebar={noteInSidebar} draft={draft} busy={busy}
    save={saveAction} navigate={navigate} drafts={noteDrafts} setDrafts={setNoteDrafts}/>;
  return <><a className="skip-link" href="#main-content">Skip to main content</a><header><a href="/" className="brand workspace-home" title="BriefReady overview"><b aria-hidden="true">B</b> BriefReady</a><span>Team TechChase</span></header><main id="main-content" tabIndex={-1}>
    <div ref={noticeBox} tabIndex={-1} className={'notice'+(failure?' notice-error':'')}>
      {offline&&<div role="status">You may be offline. Keep this tab open until you can save.</div>}
      <div role={failure?'alert':'status'}>{notice}</div>
      {refresh&&<button type="button" disabled={busy} onClick={()=>void load()}>Load latest revision</button>}
      {temporary&&<small>This demo uses temporary storage. Download your brief in Export before leaving.</small>}
    </div>
    {ready && draft && <Progress draft={draft} current={step} open={openDecision} saving={busy}
      showGuide={!editing && !estimating && (!busy||step==='Clarify')} exported={!!version && version===exportedVersion} navigate={navigate}/>}
    {!ready?<section><h1>Opening workspace</h1><button disabled={busy} onClick={load}>Retry connection</button></section>:!draft?
    <section className="intake"><div className="intro"><h1>Every great project<br/><em>starts with clarity.</em></h1><p>Transform conversations into actionable requirements, clear deliverables and confident decisions.</p></div>
    <form onSubmit={e=>{e.preventDefault();void save('POST',{original:input,input_mode:intakeMode,note})}}>
    <div className="row"><label htmlFor="original">Project request</label><button type="button" className="link" disabled={!!input} onClick={()=>{setInput(example);setIntakeMode('text')}}>Use an example</button></div>
    <textarea id="original" required maxLength={12000} value={input} onChange={e=>setInput(e.target.value)} placeholder="Paste or type the client's original message…" rows={9}/>
    <VoiceInput id="request-transcript" disabled={busy} onUse={transcript=>{
      setInput(current=>[current.trim(),transcript].filter(Boolean).join('\n').slice(0,12000));
      setIntakeMode('voice');document.getElementById('original')?.focus();
    }}/>
    <div className="row"><small>{input.length.toLocaleString()} / 12,000</small><button className="primary" disabled={busy||!input.trim()}>Analyse request →</button></div><small>Local analysis · No external AI service</small></form>
    <SideNote text={note} change={setNote} busy={busy}>
      {note.trim()&&<small>Saved when you analyse the request.</small>}
    </SideNote></section>:
    <>{!estimating&&<a className="source-shortcut" href="#source-panel">{step==='Describe'?'Jump to your project features':'Jump to original request and project features'}</a>}
    <div className="workspace">
    <article id="workspace-panel" aria-label={step} ref={panel} tabIndex={-1}>{editing?<form data-unsaved={decisionChanged} onSubmit={e=>{e.preventDefault();void save('PATCH',{revision:draft.revision,field,text:value,confirmed,complete,not_applicable:na,row_id:active?.id})}}>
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
      <p>To correct a detail, select it in Requirements. Your original words stay here for reference.</p>
      <button className="primary" onClick={()=>navigate('Requirements')}>View requirements →</button>
    </>:step==='Estimate'?<Estimates key={draft.estimate.assumptions_version} draft={draft} busy={busy} navigate={navigate}
      toggle={option=>option.selected?change('remove',option.selected):change('add-feature',option.key)}
      saveBudget={(amount,currency)=>save('POST',{revision:draft.revision,amount,currency},'/api/budget')}
      onPriority={(id,priority)=>change('priority',id,priority)}
      save={data=>save('POST',{revision:draft.revision,...data},'/api/estimate')}/>:
    step==='Review'?<><Decisions draft={draft} navigate={navigate} busy={busy} save={saveAction} edit={editor}/>
      <ExpectedResults draft={draft} busy={busy} review={review}/>
      <button className="primary" onClick={()=>navigate('Estimate')}>Continue to Estimate →</button></>:
    step==='Approve'?<><Review draft={draft} busy={busy} review={review} edit={editor} estimate={()=>navigate('Estimate')}
      open={openDecision}/></>:
    step==='Design'?<Visuals draft={draft} busy={busy}
      save={async (direction,confirm)=>{await save('POST',{...direction,confirm,revision:draft.revision},'/api/visuals')}}
      remove={id=>save('DELETE',undefined,'/api/visuals/uploads/'+id+'?revision='+draft.revision)}/>:
    step==='Clarify'?<Grill draft={draft} busy={busy} save={saveAction}
      buffer={buffer} setBuffer={setBuffer} error={replyError} clearError={()=>setReplyError('')}
      requested={jump?.step==='Clarify'?jump:undefined}/>:step==='Requirements'?<>
    <Requirements draft={draft} busy={busy} edit={editor} open={openDecision} save={saveAction} design={openVisuals}/>
    <button className="primary continue-review" onClick={()=>navigate('Clarify')}>Clarify your idea →</button></>:
    <><h2>{draft.approval.current?'Approved brief':'Draft brief'}</h2>
    <p>Revision {draft.revision}{draft.blockers.length?' · Some details still need your input':''}</p>
    <div className="actions"><button onClick={()=>navigate('Requirements')}>Edit decisions</button><button onClick={()=>navigate('Approve')}>Check your requirements</button></div>
    <DownloadBrief draft={draft} onExport={()=>setExportedVersion(version)}/>
    {(['brief','checklist','questions'] as const).map((k,i)=><section key={k}><div className="row"><h3 id={'copy-'+k}>{['Project brief','Deliverables checklist','Client questions'][i]}</h3><button aria-describedby={'copy-'+k} disabled={!handoff?.[k]} onClick={()=>copy(k==='questions'?handoff![k]:[draft.approval.current?'Approved revision '+draft.revision:'Draft revision '+draft.revision,
      draft.blockers.length?'Blocking decisions: '+draft.blockers.join(', '):'',handoff![k]].filter(Boolean).join('\n\n'),k==='brief')}>Copy</button></div>
    <pre>{handoff?.[k]||'No pending questions.'}</pre></section>)}</>}{!noteInSidebar&&developerNotes}</article>
    <aside id="source-panel" aria-labelledby={estimating?'project-toggle':'source-title'} tabIndex={-1}>
      {estimating&&<button type="button" id="project-toggle" aria-controls="project-details" aria-expanded={showProject}
        onClick={()=>setShowProject(!showProject)}>Project details and notes</button>}
      <div id="project-details" hidden={estimating&&!showProject}>
      <h2 id="source-title">{step==='Describe'?'Your draft':requestText!==draft.original?'Cleaned request':'Original request'}</h2>
      {requestEdit===null&&(step!=='Describe'||editing)&&<blockquote>{span?<>{chars.slice(0,span.start).join('')}<mark>{chars.slice(span.start,span.end).join('')}</mark>{chars.slice(span.end).join('')}</>:requestText}</blockquote>}
      {step==='Requirements'&&!editing&&(requestEdit===null?
        <button disabled={busy} onClick={()=>setRequestEdit(requestText)}>Edit cleaned request</button>:
        <form onSubmit={async e=>{
          e.preventDefault();
          if(await save('PATCH',{revision:draft.revision,text:requestEdit},'/api/request'))setRequestEdit(null);
        }}>
          <label>Cleaned request<textarea maxLength={12000} rows={7} value={requestEdit} onChange={e=>setRequestEdit(e.target.value)}/></label>
          <p>Saving updates the analysis and reopens approval. A change of design direction clears the previous page designs.</p>
          <button className="primary" disabled={busy||!requestEdit.trim()}>Save and analyse</button>
          <button type="button" onClick={()=>setRequestEdit(null)}>Cancel</button>
        </form>)}
      {requestText!==draft.original&&<details><summary>View original request</summary><p style={{whiteSpace:'pre-wrap'}}>{draft.original}</p></details>}
      <small>Saved revision {draft.revision} · {draft.approval.current?'Approved':'Draft'}</small>
      {noteInSidebar&&developerNotes}
      {!['Review','Approve','Requirements'].includes(step)&&<PendingDecisions draft={draft} busy={busy||editing} open={openDecision}/>}
      {provider&&<button disabled={busy} onClick={()=>{if(window.confirm("Send the cleaned request to "+provider+" for suggested evidence? Review all returned items before confirming."))void save("POST",undefined,"/api/assist?revision="+draft.revision)}}>Request AI review</button>}
      <button className="link" disabled={busy} onClick={()=>{if(window.confirm('Delete this draft and all of its source records?')){setNote('');setRequestEdit(null);setInput('');setIntakeMode('text');void save('DELETE',undefined,'/api/draft?revision='+draft.revision)}}}>Delete draft</button>
      {!['Review','Approve','Requirements'].includes(step)&&<Scope draft={draft} busy={busy} change={change} edit={editor}/>}<Scratchpad/>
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

