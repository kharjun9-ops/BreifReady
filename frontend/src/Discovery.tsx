import {useEffect, useRef, useState} from 'react';
import type {Draft, Row} from './main';
import './discovery.css';
import {SpeakQuestion,VoiceInput} from './Voice';

export type Question = {id:string; field:string; prompt:string; mode:string; options:string[]; target:string|null; deferred:string|null};
export type Suggestion = {id:string; field:string; text:string};
export type Change = (kind:string,key:string,text?:string,choices?:string[],complete?:boolean,inputMode?:'text'|'voice')=>Promise<void>;
type Props = {draft:Draft; busy:boolean; change:Change};

function Answer({q,row,busy,change,canFinish,visuals}:{q:Question;row?:Row;busy:boolean;change:Change;canFinish:boolean;visuals:()=>void}){
  const [choices,setChoices]=useState<string[]>([]), [text,setText]=useState(''), [complete,setComplete]=useState(false);
  const [inputMode,setInputMode]=useState<'text'|'voice'>('text');
  const title=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{title.current?.focus({preventScroll:true})},[]);
  function pick(option:string){
    setChoices(selected=>q.mode==='multi'?(selected.includes(option)?selected.filter(s=>s!==option):[...selected,option]):[option]);
  }
  return <form className="answer" onSubmit={e=>{e.preventDefault();void change('answer',q.id,text,choices,complete,text.trim()?inputMode:'text')}}>
    <small>{q.field}</small><h2 ref={title} tabIndex={-1}>{q.prompt}</h2>
    <SpeakQuestion text={q.prompt}/>
    {row && <blockquote>{row.quote}</blockquote>}
    {q.field==='Design'&&<button type="button" onClick={visuals}>Explore visual references</button>}
    <fieldset disabled={busy}><legend>{q.options.length?(q.mode==='multi'?'Choose all that apply':'Choose one'):'Your answer'}</legend>
    {q.options.map(option=><label className="option" key={option}><input type={q.mode==='multi'?'checkbox':'radio'} name="choice" checked={choices.includes(option)} onChange={()=>pick(option)}/>{option}</label>)}
    {choices.length>0&&<button className="link" type="button" onClick={()=>setChoices([])}>Clear selection</button>}
    <label htmlFor="interview-answer">{q.options.length?'Custom wording or additional detail':'Decision for the brief'}</label>
    <textarea id="interview-answer" rows={3} maxLength={12000} value={text} onChange={e=>setText(e.target.value)}/>
    <VoiceInput id="answer-transcript" onUse={transcript=>{
      setText(previous=>[previous.trim(),transcript].filter(Boolean).join('\n').slice(0,12000));
      setInputMode('voice');document.getElementById('interview-answer')?.focus();
    }}/>
    {q.id.startsWith('field-')&&<label><input type="checkbox" checked={complete} onChange={e=>setComplete(e.target.checked)}/> This field is fully specified</label>}
    <button className="primary" disabled={!choices.length&&!text.trim()}>Confirm answer →</button>
    {canFinish&&<button type="button" onClick={()=>void change('finish-field',q.id)}>Existing scope is complete</button>}
    <div className="later">{['Not sure','Decide later','Skip'].map(reason=><button type="button" key={reason} className="link" onClick={()=>void change('defer',q.id,reason)}>{reason}</button>)}</div>
    </fieldset></form>
}

export function Grill({draft,busy,change,visuals}:Props&{visuals:()=>void}){
  const pending=draft.interview.filter(q=>!q.deferred), deferred=draft.interview.filter(q=>q.deferred);
  const next=pending[0];
  return <><div className="grill-head"><h2>Grill Me</h2><small>{pending.length} pending · {deferred.length} deferred</small></div>
    {next?<Answer key={next.id} q={next} row={draft.rows.find(r=>r.id===next.target)} busy={busy} change={change} visuals={visuals}
      canFinish={next.id.startsWith('field-') && draft.rows.some(r=>r.field===next.field && r.status==='Confirmed')}/>:
    <p>{deferred.length?'You’ve reached the deferred questions. Revisit one when you’re ready.':'No open interview questions. Review your scope and handoff.'}</p>}
    {!!deferred.length&&<section><h3>Deferred questions</h3>{deferred.map(q=><div className="deferred" key={q.id}><span>{q.prompt}<small>{q.deferred}</small></span><button disabled={busy} onClick={()=>void change('revisit',q.id)}>Revisit</button></div>)}</section>}</>
}

export function Scope({draft,busy,change,edit}:{edit:(r?:Row, field?:string)=>void}&Props){
  return <section className="scope"><div className="row"><h2>Live scope</h2><button disabled={busy} onClick={()=>edit()}>Add item</button></div>
    {['Confirmed','Unclear','Missing','Suggested','Excluded'].map(status=>{
      const rows=draft.rows.filter(r=>r.status===status);
      const missing=draft.fields.filter(f=>f.status==='Missing');
      const count=status==='Suggested'?draft.suggestions.length:status==='Missing'?missing.length:rows.length;
      return <details key={status}><summary>{status}<span>{count}</span></summary>
        {status==='Missing'?missing.map(f=><button className="item" key={f.name} onClick={()=>edit(undefined,f.name)}>{f.name} →</button>):
        status==='Suggested'?draft.suggestions.map(s=><div className="scope-item" key={s.id}><p>{s.text}</p><div className="actions">
        <button disabled={busy} onClick={()=>void change('accept',s.id)}>Accept suggestion</button><button disabled={busy} onClick={()=>void change('reject',s.id)}>Reject</button></div></div>):
        rows.map(r=><div className="scope-item" key={r.id}><small>{r.field}</small><p>{r.quote}</p>
        {r.visual?<button disabled={busy} onClick={()=>edit(r)}>Edit visual direction</button>:<>
        <label>Priority<select disabled={busy} value={r.priority??''} onChange={e=>void change('priority',r.id,e.target.value)}>
        <option value="" disabled>Choose priority</option>{['Must have','Should have','Could have',"Won't have"].map(p=><option key={p}>{p}</option>)}</select></label>
        <div className="actions"><button disabled={busy} onClick={()=>edit(r)}>Edit</button><button disabled={busy} onClick={()=>{if(window.confirm('Remove this item from the project scope?'))void change('remove',r.id)}}>Remove</button></div></>}</div>)}
        {!count&&<p>No items</p>}</details>
    })}</section>
}

export function Scratchpad(){
  const [note,setNote]=useState(''), [saved,setSaved]=useState(''), [version,setVersion]=useState(-1);
  const [busy,setBusy]=useState(false), [error,setError]=useState(''), [retry,setRetry]=useState(0);
  const inFlight=useRef(false);
  useEffect(()=>{
    let active=true;
    if(version<0)fetch('/api/note').then(async r=>{if(!r.ok)throw Error();return r.json()}).then(n=>{
      if(active){setNote(n.text);setSaved(n.text);setVersion(n.version)}
    }).catch(()=>{if(active)setError('Could not load notes.')});
    return ()=>{active=false};
  },[retry,version]);
  useEffect(()=>{
    if(version<0||saved===note||busy||error)return;
    const timer=setTimeout(async()=>{
      if(inFlight.current)return;
      inFlight.current=true;setBusy(true);
      try{
        const r=await fetch('/api/note',{method:'PUT',headers:{'Content-Type':'application/json','X-BriefReady':'workspace'},body:JSON.stringify({text:note,version})});
        if(!r.ok)throw Error(r.status===409?'Notes changed elsewhere. Copy this text before reloading.':'Could not save notes.');
        const n=await r.json();setSaved(n.text);setVersion(n.version);
      }catch(e){setError((e as Error).message)}
      finally{inFlight.current=false;setBusy(false)}
    },350);
    return ()=>clearTimeout(timer);
  },[note,saved,version,busy,error]);
  useEffect(()=>{
    function warn(e:BeforeUnloadEvent){if(note!==saved){e.preventDefault();e.returnValue=''}}
    window.addEventListener('beforeunload',warn);return ()=>window.removeEventListener('beforeunload',warn);
  },[note,saved]);
  return <details className="notes"><summary>Scratchpad</summary><label htmlFor="notes">Private draft notes</label>
    <textarea id="notes" disabled={version<0} maxLength={12000} value={note} onChange={e=>setNote(e.target.value)} rows={3}/>
    <small role="status">{error||(version<0?'Loading…':note===saved?'Saved separately from scope':'Saving…')}</small>
    {error&&<button onClick={()=>{setError('');setRetry(i=>i+1)}}>Retry</button>}</details>
}

