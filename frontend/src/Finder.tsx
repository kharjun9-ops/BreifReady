import {useRef, useState} from 'react';
import type {Draft} from './main';
import './finder.css';

export type FinderState = {selected:string; detected:Record<string,string>; types:Record<string,string>; version:number};
export type Suggestion = {
  id:string; field:string; text:string; question:string; topic:string; deferred:boolean;
};
type Decision = 'accept'|'reject'|'defer-suggestion'|'revisit-suggestion';
type Props = {draft:Draft; busy:boolean; save:(kind:string,key:string)=>Promise<boolean>};

const paths = {
  search:'M19 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-2.4 5.7L22 21M8 10h6m-3-3v6',
  check:'m4 12 5 5L20 6', cross:'m6 6 12 12m0-12L6 18',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
  back:'m15 6-6 6 6 6', next:'m9 6 6 6-6 6',
};
function Icon({name}:{name:keyof typeof paths}){
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]}/>
  </svg>;
}

export function SuggestionActions({suggestion,busy,decide,compact=false}:{
  suggestion:Suggestion; busy:boolean; decide:(kind:Decision)=>void; compact?:boolean;
}){
  return <div className="finder-actions" role="group" aria-label={suggestion.text}>
    <button type="button" className="primary" disabled={busy} onClick={()=>decide('accept')}>
      {!compact&&<Icon name="check"/>}{compact?'Accept suggestion':'Accept'}</button>
    <button type="button" disabled={busy} onClick={()=>decide('reject')}>
      {!compact&&<Icon name="cross"/>}Reject</button>
    {suggestion.deferred?
      <button type="button" disabled={busy} onClick={()=>decide('revisit-suggestion')}>Revisit</button>:
      <button type="button" disabled={busy} onClick={()=>decide('defer-suggestion')}>
        {!compact&&<Icon name="clock"/>}Defer</button>}
  </div>;
}

export function Finder({draft,busy,save}:Props){
  const {selected,types,detected}=draft.finder;
  const matches=Object.keys(detected);
  const auto=matches.length>1?'Auto · Multiple types':matches.length?'Auto · '+types[matches[0]]:
    selected==='auto'?'Choose a type':'Auto-detect';
  const open=draft.suggestions.filter(s=>!s.deferred);
  const later=draft.suggestions.filter(s=>s.deferred);
  const [chosen,setChosen]=useState('');
  const [receipt,setReceipt]=useState('');
  const [showLater,setShowLater]=useState(false);
  const title=useRef<HTMLHeadingElement>(null);
  const deferredList=useRef<HTMLDetailsElement>(null);
  const index=Math.max(0,open.findIndex(s=>s.id===chosen));
  const current=open[index];
  const hasType=selected!=='auto'||matches.length>0;

  async function switchType(key:string){
    if(await save('finder-type',key)){
      setChosen('');
      setReceipt('');
      setShowLater(false);
    }
  }
  async function decide(s:Suggestion,kind:Decision){
    if(!await save(kind,s.id))return;
    const message={
      accept:'added to your brief', reject:'excluded from scope',
      'defer-suggestion':'saved for later', 'revisit-suggestion':'ready to review',
    };
    setReceipt(s.text+' · '+message[kind]);
    if(kind==='revisit-suggestion')setChosen(s.id);
    else if(!s.deferred)setChosen(open[index+1]?.id??open[index-1]?.id??'');
    const stayInList=s.deferred&&kind!=='revisit-suggestion'&&later.length>1;
    if(!stayInList)setShowLater(false);
    requestAnimationFrame(()=>{
      const target=stayInList?deferredList.current?.querySelector('summary'):title.current;
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:'nearest'});
    });
  }
  return <section className="finder" aria-labelledby="finder-title" aria-busy={busy}>
    <div className="finder-top">
      <h3 id="finder-title"><Icon name="search"/>Forgotten Requirements Finder</h3>
      <select aria-label="Project type" value={selected} disabled={busy}
        onChange={e=>void switchType(e.target.value)}>
        <option value="auto">{auto}</option>
        {Object.entries(types).map(([key,name])=><option key={key} value={key}>{name}</option>)}
      </select>
    </div>
    {draft.approval.current&&draft.suggestions.length>0&&<p>Accepting or rejecting a suggestion will reopen your brief for approval.</p>}
    <div className="finder-body">
      {current?<div aria-live="polite" aria-atomic="true">
        <small>{current.topic} · {current.text}</small>
        <h4 ref={title} tabIndex={-1}>{current.question}</h4>
      </div>:<h4 ref={title} tabIndex={-1} className="finder-empty">
        {later.length?'You’ve reviewed the suggestions. Revisit your deferred items when you’re ready.':
          hasType?'No more suggestions for this project type.':
          'Choose a project type to check for details you may have missed.'}
      </h4>}
      {current&&<div className="finder-controls">
        <SuggestionActions suggestion={current} busy={busy} decide={kind=>void decide(current,kind)}/>
        {open.length>1&&<div className="finder-pager">
          <button type="button" aria-label="Previous suggestion" disabled={busy||!index}
            onClick={()=>setChosen(open[index-1].id)}><Icon name="back"/></button>
          <span>{index+1} of {open.length}</span>
          <button type="button" aria-label="Next suggestion" disabled={busy||index===open.length-1}
            onClick={()=>setChosen(open[index+1].id)}><Icon name="next"/></button>
        </div>}
      </div>}
      <small role="status" className="finder-receipt">{receipt||(current?'Only accepted suggestions enter your project scope.':'')}</small>
    </div>
    {later.length>0&&<details ref={deferredList} open={showLater} onToggle={e=>setShowLater(e.currentTarget.open)}>
      <summary>Deferred suggestions ({later.length})</summary>
      {later.map(s=><div className="finder-saved" key={s.id}>
        <strong>{s.text}</strong><p>{s.question}</p>
        <SuggestionActions suggestion={s} busy={busy} decide={kind=>void decide(s,kind)}/>
      </div>)}
    </details>}
  </section>;
}
