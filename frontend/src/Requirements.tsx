import {useState} from 'react';
import type {Draft,Row} from './main';
import type {Destination} from './PendingDecisions';
import {EvidenceLink} from './Review';
import {fieldLabel} from './Progress';
import {Finder} from './Finder';
import './requirements.css';

type Props={
  draft:Draft; busy:boolean; edit:(row?:Row,field?:string)=>void;
  save:(kind:string,key:string)=>Promise<boolean>; open:(d:Destination)=>void; design:()=>void;
};
type Item={title:string; hint?:string; row?:Row; action:()=>void; dismiss?:()=>void};
const categories=['Confirmed','Unclear','Missing','Suggested'];
const actions=['Edit','Clarify','Decide','Add'];

export function Requirements({draft:d,busy,edit,save,open,design}:Props){
  const [tab,setTab]=useState(0);
  const groups:Item[][]=[[],[],[],[]];
  const ask=(question:string)=>open({step:'Clarify',question,revision:d.revision});
  const seen=new Set<string>();
  for(const row of d.rows){
    if(row.status==='Excluded')continue;
    const key=row.quote.trim().toLowerCase();
    if(seen.has(key))continue;
    seen.add(key);
    const q=d.interview.find(q=>q.target===row.id);
    const unclear=row.status==='Unclear';
    const foodStyle=unclear&&row.field==='Design'&&/foodie|food[- ]/i.test(row.quote);
    const title=row.field==='Features'&&/^upload /i.test(row.quote)?'Allow users to '+row.quote.toLowerCase():foodStyle?'Food-inspired theme':row.field==='Features'&&/^login$/i.test(row.quote)?'Include a login feature':row.field==='Deliverables'&&/^website$/i.test(row.quote)?'Build a website':row.field==='Objective'&&/restaurant$/i.test(row.quote)&&row.quote.split(' ').length<4?'Business · '+row.quote:row.quote;
    const classy=unclear&&row.field==='Design'&&/\bclassy\b/i.test(row.quote);
    const hint=classy?'What does “classy” look like to you? Compare five design directions.':foodStyle?'What should “foodie” look like? Compare food photography, colours and typography in Design.':
      row.field==='Design'?'Which visual style feels right?':q?.prompt;
    groups[unclear?1:0].push({title,row,hint:unclear?hint:undefined,
      action:()=>row.field==='Design'&&unclear?design():q?ask(q.id):edit(row)});
  }
  for(const q of d.interview){
    if(q.target)continue;
    const field=d.fields.find(f=>f.name===q.field);
    if(!q.topic&&field?.status!=='Missing')continue;
    const ambiguous=['donation-kind','donation-images','login-audience','booking-kind','search-filters','dashboard','notices'].includes(q.id);
    groups[ambiguous?1:2].push({title:q.id.startsWith('donation-')?q.prompt:q.topic??fieldLabel(q.field),hint:q.id.startsWith('donation-')?undefined:q.prompt,action:()=>ask(q.id)});
  }
  for(const issue of d.validation){
    if(issue.resolved||d.interview.some(q=>q.id===issue.id))continue;
    if(issue.category==='Evidence'&&issue.rows.some(id=>d.rows.some(r=>r.id===id&&r.status==='Unclear')))continue;
    groups[issue.category==='Dependency'?2:1].push({title:issue.title,hint:issue.message,action:()=>open({step:'Approve',section:'finding-'+issue.id})});
  }
  for(const s of d.suggestions)groups[3].push({title:s.text,hint:s.question,action:()=>void save('accept',s.id),dismiss:()=>void save('dismiss',s.id)});
  return <section className="requirements" data-category={categories[tab]}>
    <div className="row"><h2>What we understood</h2><button disabled={busy} onClick={()=>edit()}>Add decision</button></div>
    <div className="category-bar" role="group" aria-label="Requirement categories">
      {categories.map((label,i)=><button key={label} aria-pressed={i===tab} onClick={()=>setTab(i)}>{label} ({groups[i].length})</button>)}
    </div>
    <small role="status">{groups[tab].length} {categories[tab].toLowerCase()} · {['Approved or stated in your request','Help us understand what you meant','Decisions still needed','Optional ideas outside your scope'][tab]}</small>
    {!groups[tab].length&&<p className="empty-category">{[
      'No confirmed decisions yet. Review the open questions or add a decision.',
      'No ambiguous wording detected. Check Missing for any details still needed.',
      'No missing decisions right now.',
      'No more suggestions for this request.'
    ][tab]}</p>}
    <ol>{groups[tab].map(({title,row,hint,action,dismiss},i)=><li key={row?.id??title+i}>
      <div className="req-line"><div><strong>{title}</strong>{hint&&<small>{hint}</small>}
      {row&&d.evidence[row.id]&&<details><summary>Evidence · {d.evidence[row.id].source}</summary><EvidenceLink check={d.evidence[row.id]}/></details>}</div>
      <div className="actions"><button disabled={busy} aria-label={row?fieldLabel(row.field)+' '+title+' · '+actions[tab]:actions[tab]+' '+title} onClick={action}>{actions[tab]}</button>
      {dismiss&&<button className="link" disabled={busy} onClick={dismiss}>Dismiss</button>}</div></div>
    </li>)}</ol>
    {tab===3&&<details><summary>Suggestion settings and deferred ideas</summary><Finder draft={d} busy={busy} save={save}/></details>}
  </section>
}

export function BriefSummary({draft:d,edit}:{draft:Draft;edit:(row:Row)=>void}){
  const confirmed=d.rows.filter(r=>r.status==='Confirmed');
  const meta=['Objective','Budget','Deadline'];
  const pending=d.interview.filter(q=>q.target||q.topic||d.fields.some(f=>f.name===q.field&&f.status==='Missing'));
  return <section className="requirements">
    <h3>{d.directions.topic} · Project brief</h3>
    {meta.map(field=><p key={field}><b>{field}</b>　{confirmed.filter(r=>r.field===field).map(r=>r.quote).join(' · ')||'To be confirmed'}</p>)}
    <h4>Confirmed requirements</h4>
    <ol>{confirmed.filter(r=>!meta.includes(r.field)).map(r=><li key={r.id}>{r.quote} <button className="link" onClick={()=>edit(r)}>Edit</button></li>)}</ol>
    <details><summary>Open decisions</summary><ul>{d.rows.filter(r=>r.status==='Unclear').map(r=><li key={r.id}>{r.quote}</li>)}{pending.filter(q=>!q.target).map(q=><li key={q.id}>{q.prompt}</li>)}</ul></details>
    <details><summary>Optional ideas outside scope ({d.suggestions.length})</summary>{d.suggestions.map(s=><p key={s.id}>{s.text}</p>)}</details>
    <details><summary>Deliverables checklist</summary><div style={{whiteSpace:'pre-wrap'}}>{d.checklist}</div></details>
  </section>
}
