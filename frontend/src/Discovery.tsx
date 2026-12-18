import {useEffect, useRef, useState} from 'react';
import type {Draft, Row} from './main';
import './discovery.css';
import {fieldLabel} from './Progress';
import {SuggestionActions} from './Finder';

export type Change = (kind:string,key:string,text?:string,choices?:string[],complete?:boolean,inputMode?:'text'|'voice')=>Promise<void>;
type Props = {draft:Draft; busy:boolean; change:Change};

export function Scope({draft,busy,change,edit}:{edit:(r?:Row, field?:string)=>void}&Props){
  return <section className="scope"><div className="row"><h2>Your project features</h2><button disabled={busy} onClick={()=>edit()}>Add item</button></div>
    {['Confirmed','Unclear','Missing','Suggested','Excluded'].map(status=>{
      const rows=draft.rows.filter(r=>r.status===status);
      const missing=draft.fields.filter(f=>f.status==='Missing');
      const count=status==='Suggested'?draft.suggestions.length:status==='Missing'?missing.length:rows.length;
      return <details key={status}><summary>{status}<span>{count}</span></summary>
        {status==='Missing'?missing.map(f=><button className="item" key={f.name} onClick={()=>edit(undefined,f.name)}>{fieldLabel(f.name)} →</button>):
        status==='Suggested'?draft.suggestions.map(s=><div className="scope-item" key={s.id}>
          <small>{s.topic}{s.deferred?' · Deferred':''}</small><p><strong>{s.text}</strong><br/>{s.question}</p>
          <SuggestionActions compact suggestion={s} busy={busy} decide={kind=>void change(kind,s.id)}/>
        </div>):
        rows.map(r=><div className="scope-item" key={r.id}><small>{fieldLabel(r.field)}</small><p>{r.quote}</p>
        {r.visual?<button disabled={busy} onClick={()=>edit(r)}>Edit design details</button>:
        <div className="actions"><button disabled={busy} onClick={()=>edit(r)}>Edit</button><button disabled={busy} onClick={()=>{if(window.confirm('Remove this item from the project scope?'))void change('remove',r.id)}}>Remove</button></div>}</div>)}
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

