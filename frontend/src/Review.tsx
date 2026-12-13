import {useState} from 'react';
import type {Draft, Row} from './main';
import {EstimateSummary} from './Estimate';
import type {Estimate} from './Estimate';
import './review.css';
import {fieldLabel} from './Progress';

export type EvidenceCheck = {state:'linked'|'review'|'invalid'; source:string; context:string|null; message:string};
export type Finding = {id:string; category:string; title:string; message:string; critical:boolean; rows:string[];
  decision:string[]|null; resolved:{text:string;source:string}|null};
export type Criterion = {row:string; requirement:string; state:string; text:string};
export type Snapshot = {revision:number; approved_at:string; brief:string; checklist:string; questions:string; estimate?:Estimate};
export type Approval = {current:boolean; eligible:boolean; latest:Snapshot|null};
export type ReviewAction = (kind:'dependency'|'criterion'|'approve', key?:string, text?:string, reviewed?:boolean)=>Promise<void>;
type Props = {draft:Draft; busy:boolean; review:ReviewAction; edit:(row:Row)=>void; grill:()=>void; estimate:()=>void};

const sourceNames:Record<string,string> = {
  'Approved visual attributes':'Confirmed design details',
  'Questionnaire answer':'Your answer',
  'User decision':'Your edit',
  'Reviewed answer transcript':'Your voice answer',
  'Reviewed request transcript':'Your spoken request',
  'suggestion approval':'A suggestion you accepted',
};

export function sourceLabel(source:string){
  return sourceNames[source] ?? source;
}

export function EvidenceLink({check}:{check:EvidenceCheck}){
  return <div className="evidence-link">
    <b>{check.state==='linked'?'Matches the original wording':check.state==='invalid'?'Wording doesn’t match':'Needs review'}</b>
    <small>{sourceLabel(check.source)} · {check.message}</small>
    {check.context && <blockquote>{check.context}</blockquote>}
  </div>
}

function DecisionForm({label, initial, button, busy, save}:{
  label:string; initial:string; button:string; busy:boolean; save:(text:string)=>Promise<void>
}){
  const [text,setText]=useState(initial);
  return <form onSubmit={e=>{e.preventDefault();void save(text)}}>
    <label>{label}<textarea rows={3} value={text} maxLength={12000} onChange={e=>setText(e.target.value)}/></label>
    <button disabled={busy||!text.trim()}>{button}</button>
  </form>
}

function FindingRow({finding,draft,busy,review,edit,grill}:Props&{finding:Finding}){
  return <section className="review-item">
    <div className="row"><h4>{finding.title}</h4>
      <span className={'review-state '+(finding.resolved?'resolved':finding.critical?'critical':'')}>
        {finding.resolved?'Resolved':finding.critical?'Blocks approval':'Open decision'}
      </span></div>
    <p>{finding.message}</p>
    {finding.rows.map(id=>{
      const row=draft.rows.find(r=>r.id===id);
      return row&&<button key={id} disabled={busy} className="item review-source" onClick={()=>edit(row)}>
        <span>{row.quote}</span><small>{fieldLabel(draft,row.field)} · Check this detail →</small>
      </button>
    })}
    {finding.id==='payment-methods'&&<button onClick={grill}>Answer payment questions</button>}
    {finding.decision&&<DecisionForm key={finding.resolved?.source??finding.decision.join(',')}
      label="Agreed decision" initial={finding.resolved?.text??''}
      button={finding.resolved?'Update decision':'Save decision'} busy={busy}
      save={text=>review('dependency',finding.id,text)}/>}
  </section>
}

export function Review(props:Props){
  const {draft,busy,review}=props;
  const [acknowledgedRevision,setAcknowledgedRevision]=useState<number|null>(null);
  const acknowledged=acknowledgedRevision===draft.revision;
  const {latest,current,eligible}=draft.approval;
  return <div className="review-workspace">
    <h2>Review before approval</h2>
    <p>Compare the details with your request and confirm how each feature should work.</p>
    {['Evidence','Conflict','Dependency'].map(category=>{
      const findings=draft.validation.filter(f=>f.category===category);
      return <section key={category} className="review-group">
        <h3>{category==='Conflict'?'Details that disagree':category==='Dependency'?'Decisions your features depend on':'Where the details came from'}</h3>
        {category==='Evidence'&&<p>Details matched to the original wording · {Object.values(draft.evidence).filter(e=>e.state==='linked').length}</p>}
        {findings.length?findings.map(f=><FindingRow key={f.id} finding={f} {...props}/>):<small>Nothing to resolve here.</small>}
        {category==='Conflict'&&draft.conflict_resolutions.length>0&&
          <details className="review-history"><summary>Past decisions</summary>
            {draft.conflict_resolutions.map((item,i)=><p key={i}><b>{item.title}</b><br/>
              {draft.sources.find(s=>s.id===item.source)?.text} · Version {item.revision}
            </p>)}
          </details>}
      </section>
    })}
    <section className="review-group">
      <h3>How we’ll know it’s complete</h3>
      <p>Check or edit the result you expect for each feature. Your developer can test it after the work is built.</p>
      {draft.criteria.length?draft.criteria.map(c=><section className="review-item" key={c.row}>
        <div className="row"><h4>{c.requirement}</h4><span className={'review-state '+(c.state==='Reviewed'?'resolved':'critical')}>{c.state}</span></div>
        <DecisionForm key={c.state+':'+c.text} label="Expected result" initial={c.text}
          button={c.state==='Reviewed'?'Update expected result':'Confirm expected result'}
          busy={busy} save={text=>review('criterion',c.row,text)}/>
      </section>):<small>Confirmed features will appear here.</small>}
    </section>
    <section className="review-group final-review">
      <h3>Final approval</h3>
      <div className="row"><h4>Estimated cost and time</h4><button onClick={props.estimate}>Check rates and hours</button></div>
      {current&&!latest?.estimate?<small>This approved version has no recorded estimate.</small>:
        <EstimateSummary estimate={current&&latest?.estimate?latest.estimate:draft.estimate}/>}
      {current&&latest?<p className="approval-status">Version {latest.revision} approved on <time dateTime={latest.approved_at}>{new Date(latest.approved_at).toLocaleString()}</time>.</p>:
      <>
        {!eligible&&<div className="block"><b>Resolve these items before approval</b><ul>{draft.blockers.map(b=><li key={b}>{b}</li>)}</ul></div>}
        {eligible&&<p>Check version {draft.revision} below, including any unanswered questions.</p>}
        <details><summary>Preview this version</summary><pre>{draft.brief}</pre><h4>Project checklist</h4>
          <pre>{draft.checklist}</pre>{draft.questions&&<><h4>Open questions</h4><pre>{draft.questions}</pre></>}
        </details>
        <label><input type="checkbox" checked={acknowledged} disabled={!eligible||busy}
          onChange={e=>setAcknowledgedRevision(e.target.checked?draft.revision:null)}/>
          {' '}I checked the request, project details, expected results and open questions in version {draft.revision}.</label>
        <button className="primary" disabled={!eligible||!acknowledged||busy} onClick={()=>void review('approve','','',true)}>Approve version {draft.revision}</button>
      </>}
      {latest&&!current&&<details className="review-history"><summary>Previous approval · version {latest.revision}</summary>
        <p>Approved <time dateTime={latest.approved_at}>{new Date(latest.approved_at).toLocaleString()}</time></p>
        <pre>{latest.brief}</pre>
      </details>}
    </section>
  </div>
}

