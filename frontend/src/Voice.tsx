import {useEffect, useRef, useState} from 'react';
import './multimodal.css';

type SpeechResult = {isFinal:boolean; [index:number]:{transcript:string}};
type Recognition = {
  lang:string; continuous:boolean; interimResults:boolean;
  onstart:(()=>void)|null; onend:(()=>void)|null;
  onresult:((event:{results:ArrayLike<SpeechResult>})=>void)|null;
  onerror:((event:{error:string})=>void)|null;
  start:()=>void; stop:()=>void; abort:()=>void;
};
type VoiceWindow = Window & {
  SpeechRecognition?:new()=>Recognition;
  webkitSpeechRecognition?:new()=>Recognition;
};

const speechErrors:Record<string,string> = {
  'not-allowed':'Microphone permission was declined. Allow it in the browser or keep typing.',
  'service-not-allowed':'This browser could not use its speech service. You can keep typing.',
  'audio-capture':'No microphone is available. You can keep typing.',
  'no-speech':'No speech was detected. Try again or keep typing.',
  'network':'The browser speech service did not respond. You can keep typing.',
};

export function VoiceInput({id,onUse,disabled}:{id:string;onUse:(text:string)=>void;disabled?:boolean}){
  const browser=window as VoiceWindow;
  const Engine=browser.SpeechRecognition??browser.webkitSpeechRecognition;
  const [expanded,setExpanded]=useState(false);
  const [consent,setConsent]=useState(false);
  const [phase,setPhase]=useState<'idle'|'starting'|'recording'|'stopping'|'review'>('idle');
  const [text,setText]=useState(''), [message,setMessage]=useState('');
  const active=useRef<Recognition|null>(null);
  const timeout=useRef<number|undefined>(undefined);
  const last=useRef('');
  const editor=useRef<HTMLTextAreaElement>(null);
  const holdTimer=useRef<number|undefined>(undefined);
  const holding=useRef(false);
  const stopOnStart=useRef(false);
  const ignoreClick=useRef(false);

  useEffect(()=>()=>{
    window.clearTimeout(timeout.current);
    window.clearTimeout(holdTimer.current);
    const recording=active.current;
    active.current=null;
    recording?.abort();
  },[]);
  useEffect(()=>{
    if(phase==='review')editor.current?.focus({preventScroll:true});
  },[phase]);

  function stop(){
    if(!active.current)return;
    setPhase('stopping');
    window.clearTimeout(timeout.current);
    try{
      timeout.current=window.setTimeout(()=>cancel('No transcript was returned. Try again or keep typing.'),5000);
      active.current.stop();
    }
    catch{cancel('Recording could not finish. Try again or keep typing.')}
  }

  function cancel(status='Recording discarded.'){
    const recording=active.current;
    active.current=null;
    window.clearTimeout(timeout.current);
    window.clearTimeout(holdTimer.current);
    holding.current=false;
    recording?.abort();
    last.current='';
    setText('');
    setPhase('idle');
    setMessage(status);
  }

  function start(){
    if(!Engine||!consent||active.current||disabled)return;
    setMessage('');
    setText('');
    last.current='';
    stopOnStart.current=false;
    try{
      const recording=new Engine();
      active.current=recording;
      recording.lang='en-US';
      recording.continuous=false;
      recording.interimResults=true;
      recording.onstart=()=>{
        if(active.current!==recording)return;
        if(stopOnStart.current)stop();
        else setPhase('recording');
      };
      recording.onresult=event=>{
        if(active.current!==recording)return;
        const results=Array.from(event.results);
        const transcript=results.map(result=>result[0]?.transcript??'').join(' ').trim().slice(0,12000);
        last.current=transcript;
        setText(transcript);
      };
      recording.onend=()=>{
        if(active.current!==recording)return;
        active.current=null;
        window.clearTimeout(timeout.current);
        setPhase(last.current?'review':'idle');
        setMessage(last.current?'Transcript ready to review.':'No speech was captured. Try again or keep typing.');
      };
      recording.onerror=event=>{
        if(active.current===recording)cancel(speechErrors[event.error]??'Voice input was interrupted. Try again or keep typing.');
      };
      setPhase('starting');
      recording.start();
      timeout.current=window.setTimeout(()=>stop(),30000);
    }catch{
      cancel('Voice input could not start. Check browser settings or keep typing.');
    }
  }

  return <details className="voice-control" open={expanded} onToggle={e=>{
    const open=e.currentTarget.open;
    setExpanded(open);
    if(!open&&active.current)cancel();
  }}>
    <summary>Voice input</summary>
    {!Engine||!window.isSecureContext?<p>Voice input is unavailable here. You can still type.</p>:<>
      <p>Your browser’s speech service may process the recording remotely. BriefReady stores the text you submit.</p>
      {phase==='idle'&&<>
        <label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> {' '}Allow browser speech processing</label>
      </>}
      {phase!=='review'&&<button type="button" disabled={!consent||disabled||phase==='stopping'}
        aria-describedby={phase==='idle'?id+'-help':undefined}
        onPointerDown={e=>{
          if(e.pointerType!=='mouse'||e.button!==0||phase!=='idle')return;
          e.currentTarget.setPointerCapture(e.pointerId);
          holdTimer.current=window.setTimeout(()=>{
            holding.current=true;
            start();
          },300);
        }}
        onPointerUp={()=>{
          window.clearTimeout(holdTimer.current);
          if(!holding.current)return;
          holding.current=false;
          ignoreClick.current=true;
          window.setTimeout(()=>{ignoreClick.current=false},0);
          if(phase==='starting')stopOnStart.current=true;
          else if(phase==='recording')stop();
        }}
        onPointerCancel={()=>cancel()}
        onClick={()=>{
          if(ignoreClick.current){ignoreClick.current=false;return}
          if(phase==='idle')start();
          else if(phase==='recording')stop();
          else if(phase==='starting')stopOnStart.current=true;
        }}>{phase==='idle'?'Push to talk':'Stop & review'}</button>}
      {phase==='idle'&&<small id={id+'-help'}>Hold to talk, or press once to start and again to stop.</small>}
      {['starting','recording','stopping'].includes(phase)&&<>
        <div className="voice-stage" role="status"><span aria-hidden="true"/>{
          phase==='starting'?'Waiting for microphone…':phase==='recording'?'Recording · up to 30 seconds':'Finishing transcript…'
        }</div>
        {text&&<p className="live-transcript">{text}</p>}
        <div className="actions">
          <button type="button" onClick={()=>cancel()}>Cancel recording</button>
        </div>
      </>}
      {phase==='review'&&<>
        <label htmlFor={id}>Edit transcript</label>
        <textarea id={id} ref={editor} rows={3} maxLength={12000} value={text} onChange={e=>setText(e.target.value)}/>
        <small>Check names, dates, amounts, and requirements before using this text.</small>
        <div className="actions">
          <button type="button" disabled={!text.trim()||disabled} onClick={()=>{
            onUse(text.trim());setText('');setPhase('idle');setMessage('Transcript added to the editable text field.');
          }}>Use transcript</button>
          <button type="button" onClick={()=>cancel('Transcript discarded.')}>Discard transcript</button>
        </div>
      </>}
    </>}
    {message&&<small role="status">{message}</small>}
  </details>
}

export function SpeakQuestion({text}:{text:string}){
  const [speaking,setSpeaking]=useState(false), [error,setError]=useState('');
  const utterance=useRef<SpeechSynthesisUtterance|null>(null);
  const synthesis=window.speechSynthesis;

  useEffect(()=>()=>{if(utterance.current){utterance.current=null;synthesis?.cancel()}},[synthesis]);
  if(!synthesis||typeof SpeechSynthesisUtterance==='undefined')return null;

  function toggle(){
    if(utterance.current){
      utterance.current=null;
      synthesis.cancel();
      setSpeaking(false);
      return;
    }
    setError('');
    try{
      const current=new SpeechSynthesisUtterance(text);
      current.lang='en-US';
      const local=synthesis.getVoices().find(voice=>voice.localService&&voice.lang.startsWith('en'));
      if(local)current.voice=local;
      current.onend=()=>{if(utterance.current===current){utterance.current=null;setSpeaking(false)}};
      current.onerror=()=>{
        if(utterance.current===current){
          utterance.current=null;setSpeaking(false);setError('This browser could not read the question aloud.');
        }
      };
      utterance.current=current;
      setSpeaking(true);
      synthesis.speak(current);
    }catch{
      utterance.current=null;
      setSpeaking(false);
      setError('This browser could not read the question aloud.');
    }
  }
  return <div className="spoken-control">
    <button type="button" onClick={toggle}>{speaking?'Stop reading':'Read question aloud'}</button>
    <small>{error||'Your browser’s speech service may process the question text.'}</small>
  </div>
}

