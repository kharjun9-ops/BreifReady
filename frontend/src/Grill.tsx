import {useEffect, useRef, useState} from 'react';
import type {Draft} from './main';
import {fieldLabel} from './Progress';
import {SpeakQuestion, VoiceInput} from './Voice';
import './grill.css';

export type Question = {
  id:string; field:string; prompt:string; mode:string; options:string[];
  target:string|null; deferred?:string|null; topic?:string; parent?:string|null;
};
export type Turn = {
  id:string; question:Question; kind:'answer'|'defer'|'finish-field'; answer:string;
  choices:string[]; details:string; voice:boolean; edited:boolean;
  status:'current'|'replaced'|'past'|'deferred';
};
type Props = {
  draft:Draft; busy:boolean; requested?:{question:string;revision:number};
  buffer:ReplyBuffer; setBuffer:React.Dispatch<React.SetStateAction<ReplyBuffer>>;
  error:string; clearError:()=>void;
  save:(kind:string,key:string,text?:string,choices?:string[],mode?:'text'|'voice')=>Promise<boolean>;
};
type Input = {choices:string[]; details:string; voice:boolean};
export type ReplyBuffer = {editing?:string; replies:Record<string,Input>};

function History({turns,disabled,edit}:{turns:Turn[];disabled:boolean;edit:(turn:Turn)=>void}){
  const [all,setAll]=useState(false);
  const extra=turns.length-2;
  return <div className="grill-log" role="region" aria-label="Conversation history">
    <div className="grill-log-heading">
      <h3>Conversation history</h3>
      {extra>0&&<button type="button" className="link" aria-expanded={all} aria-controls="grill-turns"
        onClick={()=>setAll(!all)}>{all?'Show recent replies':'Show all '+turns.length+' replies'}</button>}
    </div>
    <ol id="grill-turns">{(all?turns:turns.slice(-2)).map(turn=>{
      const current=turn.status==='current';
      const label=turn.status==='deferred'?'Saved for later':turn.status==='replaced'?'Replaced':
        turn.status==='past'?'No longer active':turn.edited?'Edited':turn.voice?'Voice reply':'';
      return <li key={turn.id} className={'turn turn-'+turn.status}>
        <div className="grill-said"><span aria-hidden="true">B</span>
          <p><span className="grill-sr">BriefReady asked </span>{turn.question.prompt}</p>
        </div>
        <div className="grill-reply">
          <p><span className="grill-sr">You answered </span>
            <span>{[...turn.choices,turn.details].filter(Boolean).join(', ')||turn.answer}</span></p>
          <div>{label&&<small>{label}</small>}
            {current&&<button type="button" disabled={disabled} className="link"
              aria-description={turn.question.prompt} onClick={()=>edit(turn)}>
              <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor"
                strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
                <path d="m3 13 10-10a2.6 2.6 0 0 1 4 4L7 17l-5 1zM11 5l4 4"/>
              </svg>Edit answer</button>}
          </div>
        </div>
      </li>;
    })}</ol>
  </div>;
}

export function Grill({draft,busy,save,requested,buffer,setBuffer,error,clearError}:Props){
  // Opening a deferred decision previews it without changing the saved draft.
  const selected=requested?.revision===draft.revision?draft.interview.find(q=>q.id===requested.question):undefined;
  const pending=draft.interview.filter(q=>!q.deferred||q===selected);
  const deferred=draft.interview.filter(q=>q.deferred&&q!==selected);
  const prior=draft.conversation.find(t=>t.id===buffer.editing&&t.status==='current');
  const q=prior?.question??selected??pending[0];
  // Never transplant an unfinished reply onto a different question or branch.
  const key=prior?.id??JSON.stringify([q?.id,q?.prompt,q?.parent,q?.options,
    q?.target&&draft.rows.find(r=>r.id===q.target)?.source]);
  const input=buffer.replies[key]??{choices:prior?.choices??[],details:prior?.details??'',voice:false};
  const title=useRef<HTMLHeadingElement>(null);
  const anchor=useRef<HTMLButtonElement|null>(null);
  const first=useRef(true);
  const size=draft.conversation.length;
  const answered=draft.conversation.filter(t=>t.status==='current').length;
  const [feedback,setFeedback]=useState('');

  useEffect(()=>{
    if(requested){
      setBuffer(prev=>({...prev,editing:undefined}));
      setFeedback('');
    }
  },[requested,setBuffer]);

  useEffect(()=>{
    if(anchor.current){
      anchor.current.focus();
      anchor.current=null;
      return;
    }
    title.current?.focus({preventScroll:true});
    if(!first.current&&title.current){
      const rect=title.current.getBoundingClientRect();
      if(rect.top<50||rect.bottom>window.innerHeight-300)title.current.scrollIntoView({block:'start'});
    }
    first.current=false;
  },[q?.id,prior?.id,size]);

  function update(values:Partial<Input>){
    clearError();
    setBuffer(prev=>({...prev,replies:{...prev.replies,[key]:{...input,...values}}}));
  }
  function pick(value:string){
    const selected=input.choices;
    update({choices:q.mode!=='multi'?[value]:selected.includes(value)?
      selected.filter(s=>s!==value):[...selected,value]});
  }
  const origin=useRef<HTMLButtonElement|null>(null);
  function edit(turn:Turn){
    origin.current=document.activeElement instanceof HTMLButtonElement?document.activeElement:null;
    setFeedback('');
    clearError();
    setBuffer(prev=>({...prev,editing:turn.id}));
  }
  function clearReply(){
    clearError();
    setBuffer(prev=>{
      const replies={...prev.replies};
      delete replies[key];
      return {replies};
    });
  }
  function cancel(){
    anchor.current=origin.current;
    clearReply();
  }
  async function submit(kind:'answer'|'finish-field'|'defer',reason=''){
    if(busy)return;
    const saved=prior?await save('edit-answer',prior.id,reason||input.details,reason?[]:input.choices,
      input.voice?'voice':'text'):
      kind==='answer'?await save('answer',q.id,input.details,input.choices,input.voice?'voice':'text'):
        await save(kind,q.id,reason);
    if(!saved)return;
    clearReply();
    setFeedback(prior?'Answer updated. I checked the related questions again.':'');
  }
  const row=!prior&&q?.target?draft.rows.find(r=>r.id===q.target):null;
  const canFinish=!prior&&q?.id.startsWith('field-')&&draft.rows.some(r=>r.field===q.field&&r.status==='Confirmed');
  return <div className="grill">
    <div className="grill-head"><h2>Let’s clarify your idea</h2>
      <small>{pending.length} to answer · {deferred.length} saved for later</small></div>
    {!!size&&<History turns={draft.conversation} disabled={busy||!!prior} edit={edit}/>}
    <div role="status" className="grill-feedback">{feedback}</div>
    {q?<form className="answer" key={prior?.id??q.id+'-'+size} data-question={q.id}
      data-editing={!!prior} data-unsaved={!!prior||!!input.details||!!input.choices.length}
      onSubmit={e=>{e.preventDefault();void submit('answer')}}>
      <div className="grill-question">
        {!prior&&<div className="question-progress">Question {answered+1} of {answered+pending.length+deferred.length}
          <progress aria-label="Clarification progress" value={answered+1} max={answered+pending.length+deferred.length}/></div>}
        <small>{prior?'Editing your answer':'Grill Me'} · {q.topic??fieldLabel(q.field)}</small>
        <h3 id="current-question" ref={title} tabIndex={-1}>{q.prompt}</h3>
        {row&&<blockquote>{row.quote}</blockquote>}
        {row&&draft.evidence[row.id]?.invalid_answer&&!error&&
          <p className="grill-hint">{draft.evidence[row.id].message}</p>}
        <SpeakQuestion text={q.prompt}/>
      </div>
      {prior&&<p className="grill-hint">Changing this answer updates your brief and may reopen related questions.
        {draft.approval.current?' You’ll need to approve the new revision.':''}</p>}
      <fieldset disabled={busy}>
        <legend>{q.options.length?(q.mode==='multi'?'Choose all that apply':'Choose one'):'Your answer'}</legend>
        <div className="grill-options">
          {q.options.map(option=><label className="option" key={option}>
            <input type={q.mode==='multi'?'checkbox':'radio'} name="choice" checked={input.choices.includes(option)}
              onChange={()=>pick(option)}/>{option}</label>)}
          {input.choices.length>0&&<button className="link" type="button" onClick={()=>update({choices:[]})}>Clear selection</button>}
        </div>
        <div className="grill-composer">
          <label htmlFor="interview-answer">{q.mode==='yesno'?'Add details (optional)':
            q.options.length?'Add details or write your own answer':'What should the brief say?'}</label>
          <textarea id="interview-answer" rows={2} maxLength={12000} value={input.details}
            aria-invalid={!!error} aria-describedby={error?'reply-error':undefined}
            onChange={e=>update({details:e.target.value})}/>
          <VoiceInput id="answer-transcript" disabled={busy} onUse={transcript=>{
            update({details:[input.details.trim(),transcript].filter(Boolean).join('\n').slice(0,12000),voice:true});
            document.getElementById('interview-answer')?.focus();
          }}/>
        </div>
        {error&&<p id="reply-error" className="reply-error" role="alert">{error}</p>}
        <div className="grill-submit">
          <button className="primary" disabled={!input.choices.length&&!input.details.trim()}>
            {prior?'Save changes':'Confirm answer'}</button>
          {prior&&<button type="button" onClick={cancel}>Cancel edit</button>}
          {canFinish&&<button type="button" disabled={!!input.choices.length||!!input.details.trim()}
            onClick={()=>void submit('finish-field')}>Nothing else to add</button>}
        </div>
        <div className="grill-later">{(prior?['Decide later']:['Not sure','Decide later','Skip']).map(reason=>
          <button type="button" key={reason} className="link" onClick={()=>void submit('defer',reason)}>{reason}</button>)}</div>
      </fieldset>
    </form>:<h3 tabIndex={-1} ref={title}>{deferred.length?'You can return to the questions below whenever you’re ready.':
      'You’re caught up. Continue to the next step when you’re ready.'}</h3>}
    {!!deferred.length&&<section className="grill-deferred"><h3>Questions for later</h3>
      {deferred.map(item=><div key={item.id}><span>{item.prompt}<small>{item.deferred}</small></span>
        <button type="button" disabled={busy||!!prior} aria-description={item.prompt}
          onClick={()=>void save('revisit',item.id)}>Revisit</button></div>)}
    </section>}
  </div>;
}
