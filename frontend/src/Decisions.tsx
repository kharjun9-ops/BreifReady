import {useState} from 'react';
import type {Draft,Row} from './main';
import type {Step} from './Progress';

type Props={draft:Draft;busy:boolean;save:(kind:string,key:string,text?:string)=>Promise<boolean>;navigate:(s:Step)=>void};
type NoteDrafts=Partial<Record<Step,string>>;

export function SideNote({text,change,busy,children}:{
  text:string;change:(value:string)=>void;busy:boolean;children?:React.ReactNode;
}){
  return <div className="side-note">
    <label htmlFor="developer-note">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 3h16v12l-6 6H4zM14 21v-6h6M8 8h8M8 12h5"/>
      </svg>
      Note for the developer
      <small>Optional</small>
    </label>
    <textarea id="developer-note" rows={2} disabled={busy} maxLength={2000}
      placeholder="Anything else they should know?" value={text} onChange={e=>change(e.target.value)}/>
    {children}
  </div>;
}

export function Notes({draft,busy,save,step,navigate,drafts,setDrafts,sidebar}:Props & {
  sidebar:boolean;
  step:Step;drafts:NoteDrafts;setDrafts:React.Dispatch<React.SetStateAction<NoteDrafts>>;
}){
  const notes=draft.developer_notes??{};
  const [source,setSource]=useState(step);
  const text=drafts[source]??notes[source]??'';
  const changed=text.trim()!==(notes[source]??'');
  async function saveNote(){
    if(await save('note',source,text)){
      setDrafts(prev=>{const copy={...prev};delete copy[source];return copy});
    }
  }
  const [proposal,setProposal]=useState('');
  const change=(value:string)=>setDrafts(prev=>({...prev,[source]:value}));
  const propose=notes[source]&&<details><summary>Propose a feature from this note</summary>
    <label>Feature for review<input value={proposal} onChange={e=>setProposal(e.target.value)}/></label>
    <button disabled={busy||!proposal.trim()} onClick={async()=>{if(await save('propose-note',source,proposal))navigate('Requirements')}}>Send for review</button>
  </details>;
  if(sidebar){
    return <SideNote text={text} change={change} busy={busy}>
      {changed&&<div className="row">
        <small>Unsaved</small>
        <button type="button" disabled={busy} onClick={()=>void saveNote()}>{text.trim()?'Save note':'Remove note'}</button>
      </div>}
      {!changed&&propose}
    </SideNote>;
  }
  return <details className="devnotes"><summary>Additional notes for the developer ({Object.keys(notes).length})</summary>
    {Object.entries(notes).map(([key,value])=><div key={key}>
      <p><b>{key}</b> · {value}</p>
      <button type="button" disabled={busy} onClick={()=>{setSource(key as Step);setProposal('')}}>Edit {key} note</button>
    </div>)}
    {source!==step&&<button type="button" onClick={()=>{setSource(step);setProposal('')}}>Back to {step} note</button>}
    <label>{source} note<textarea rows={3} disabled={busy} maxLength={2000} value={text}
      onChange={e=>change(e.target.value)}/></label>
    {changed&&<small>Unsaved · Kept in this tab until you refresh.</small>}
    <button disabled={busy||!changed} onClick={()=>void saveNote()}>{text.trim()?'Save note':'Remove note'}</button>
    {propose}
  </details>
}

const labels=['Confirmed','Unclear','Missing','Suggested','Additional decisions from Grill Me'];
export function Decisions({draft:d,busy,save,navigate,edit}:Props & {edit:(row:Row)=>void}){
  const groups=labels.map(()=>[] as {label:string;row?:Row;origin?:string;status?:string;finding?:boolean}[]);
  for(const row of d.rows){
    const section=row.suggestion?3:row.review_group??(row.status==='Unclear'?1:0);
    groups[section].push({row,label:/^website$/i.test(row.quote)?"Build a website":/^login$/i.test(row.quote)?"Include login":row.quote,origin:row.origin_text});
  }
  for(const q of d.interview){
    if(q.target||(!q.topic&&!d.fields.some(f=>f.name===q.field&&f.status==='Missing')))continue;
    groups[['donation-kind','donation-images','booking-kind','search-filters','dashboard','notices','login-audience'].includes(q.id)?1:2]
      .push({label:q.prompt,status:'Unresolved'});
  }
  for(const issue of d.validation){
    if(d.interview.some(q=>q.id===issue.id))continue;
    if(issue.category==='Evidence'&&issue.rows.some(id=>d.rows.some(r=>r.id===id&&r.status==='Unclear')))continue;
    groups[issue.category==='Dependency'?2:1].push({label:issue.title,origin:issue.resolved?.text??issue.message,
      status:issue.resolved?'Resolved':'Unresolved',finding:true});
  }
  for(const field of d.fields.filter(f=>f.status==='Not applicable')){
    groups[2].push({label:field.name,status:'Not applicable'});
  }
  for(const label of Object.values(d.dismissed_labels??{}))groups[3].push({label,status:'Dismissed'});
  return <div className="decisions"><h2>Review your decisions</h2>
    <p>Choose what to include in your project.</p>
    {labels.map((label,i)=><details key={label}><summary>{label} ({groups[i].length})</summary>
      <ol>{groups[i].map(({row,label,origin,status,finding},index)=>{
        const included=row?.status==='Confirmed'||status==='Resolved',open=row?.status==='Unclear';
        const changes=d.decision_log?.filter(e=>e.id===row?.id)??[];
        const design=row?.field==='Design';
        return <li key={row?.id??index}><label>
          <input type="checkbox" checked={included} disabled={!row||busy||open||row.visual||row.id==='approved-visual-direction'}
            onChange={()=>row&&void save('include',row.id)}/> {label}</label>
          <small>{status??(included?i===3?'Accepted':'Included':open?'Unresolved':i===3?'Rejected':'Excluded')}
          {origin&&origin!==label?' · '+origin:''}</small>
          {(!row||open||design)&&(!status||status==='Unresolved')&&<button className="link" onClick={()=>finding?navigate('Approve'):design?navigate('Design'):row?edit(row):navigate('Clarify')}>{design?'Open Design':'Resolve'}</button>}
          {changes.length>0&&<details><summary>Decision history</summary>
            {changes.map(e=><p key={e.revision}>Revision {e.revision} · {e.included?'Included':'Excluded'} · {e.text}</p>)}
          </details>}
        </li>
      })}</ol>
      {!groups[i].length&&<small>No decisions here yet.</small>}
    </details>)}
  </div>
}
