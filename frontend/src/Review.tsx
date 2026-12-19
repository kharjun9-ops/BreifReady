import {useEffect,useId,useState} from 'react';
import type {Draft, Row} from './main';
import {EstimateSummary} from './Estimate';
import type {Estimate} from './Estimate';
import type {Direction} from './Visuals';
import './review.css';
import {blockerLabel,fieldLabel} from './Progress';
import {PendingDecisions} from './PendingDecisions';
import type {Destination} from './PendingDecisions';

export type EvidenceCheck = {state:'linked'|'review'|'invalid'; source:string; context:string|null; message:string; invalid_answer?:boolean};
export type Finding = {id:string; category:string; title:string; message:string; critical:boolean; rows:string[];
  decision:string[]|null; resolved:{text:string;source:string}|null};
export type Criterion = {row:string; requirement:string; state:string; text:string};
export type Snapshot = {revision:number; approved_at:string; brief:string; checklist:string; questions:string; estimate?:Estimate; visuals?:Direction};
export type Approval = {current:boolean; eligible:boolean; latest:Snapshot|null};
export type ReviewAction = (kind:'dependency'|'criterion'|'criteria'|'approve', key?:string, text?:string, reviewed?:boolean)=>Promise<boolean>;
type Props = {draft:Draft; busy:boolean; review:ReviewAction; edit:(row:Row)=>void; open:(target:Destination)=>void; estimate:()=>void};

export function EvidenceLink({check}:{check:EvidenceCheck}){
  return <div className="evidence-link">
    <b>{check.state==='linked'?'Source matched':check.state==='invalid'?'Source mismatch':'Needs review'}</b>
    <small>{check.source} · {check.message}</small>
    {check.context && <blockquote>{check.context}</blockquote>}
  </div>
}

function DecisionForm({label, initial, button, busy, save, changed}:{
  label:string; changed?:(value:boolean)=>void; initial:string; button:string; busy:boolean; save:(text:string)=>Promise<unknown>
}){
  const [text,setText]=useState(initial);
  const control=useId();
  return <form data-unsaved={text!==initial} onSubmit={e=>{e.preventDefault();void save(text)}}>
    <label htmlFor={control}>{label}</label><textarea id={control} rows={3} value={text} maxLength={12000} onChange={e=>{setText(e.target.value);changed?.(e.target.value!==initial)}}/>
    <button disabled={busy||!text.trim()}>{button}</button>
  </form>
}

function FindingRow({finding,draft,busy,review,edit,open}:Props&{finding:Finding}){
  return <section id={'finding-'+finding.id} tabIndex={-1} className="review-item">
    <div className="row"><h4>{blockerLabel(finding.title)}</h4>
      <span className={'review-state '+(finding.resolved?'resolved':finding.critical?'critical':'')}>
        {finding.resolved?'Resolved':finding.critical?'Blocks approval':'Open decision'}
      </span></div>
    <p>{finding.message}</p>
    {finding.rows.map(id=>{
      const row=draft.rows.find(r=>r.id===id);
      return row&&<button key={id} disabled={busy} className="item review-source" onClick={()=>edit(row)}>
        <span>{row.quote}</span><small>{fieldLabel(row.field)} · Review decision →</small>
      </button>
    })}
    {finding.id==='payment-methods'&&<button disabled={busy} onClick={()=>open({
      step:'Clarify',question:finding.id,revision:draft.revision
    })}>Answer payment questions</button>}
    {finding.decision&&<DecisionForm key={finding.resolved?.source??finding.decision.join(',')}
      label="Agreed decision" initial={finding.resolved?.text??''}
      button={finding.resolved?'Update decision':'Save decision'} busy={busy}
      save={text=>review('dependency',finding.id,text)}/>}
  </section>
}

export function Review(props:Props){
  const {draft,busy,review}=props;
  const [acknowledgedRevision,setAcknowledgedRevision]=useState<number|null>(null);
  const [hasEdits,setHasEdits]=useState(false);
  const acknowledged=acknowledgedRevision===draft.revision;
  const {latest,current,eligible}=draft.approval;
  return <div className="review-workspace">
    <h2>Approve your project brief</h2>
    <dl className="signoff">
      {['Objective','Features','Design'].map(field=>{
        const values=draft.rows.filter(r=>r.field===field&&r.status==='Confirmed').map(r=>r.quote);
        if(field==='Objective'&&!values.length)values.push(...draft.rows.filter(r=>r.site_goal&&r.status==='Confirmed').map(r=>r.quote));
        if(field==='Features')values.push(...draft.rows.filter(r=>r.field==='Deliverables'&&r.status==='Confirmed').map(r=>r.quote));
        return <div key={field}><dt>{field}</dt><dd>{field==='Design'&&draft.visuals.approved&&draft.visuals.slides?.length?
          [...new Set(draft.visuals.slides.map(s=>s.theme+' · '+s.font))].join(', '):
          values.slice(0,4).join(' · ')+(values.length>4?' + '+(values.length-4)+' more':'')||'To be confirmed'}</dd></div>
      })}
      <div><dt>Selected scope</dt><dd>{draft.estimate.items.length} items · {draft.estimate.preview.options.filter(o=>o.selected).map(o=>o.label).join(', ')||'Current requirements'}</dd></div>
    </dl>
    {['Evidence','Conflict','Dependency'].map(category=>{
      const findings=draft.validation.filter(f=>f.category===category);
      if(!findings.some(f=>!f.resolved))return null;
      return <section key={category} className="review-group">
        <h3>{category==='Conflict'?'Details that disagree':category==='Dependency'?'Decisions your features depend on':'Where the details came from'}</h3>
        {category==='Evidence'&&<p>Details matched to the original wording · {Object.values(draft.evidence).filter(e=>e.state==='linked').length}</p>}
        {findings.length?findings.map(f=><FindingRow key={f.id} finding={f} {...props}/>):<small>Nothing to resolve here.</small>}
        {category==='Conflict'&&draft.conflict_resolutions.length>0&&
          <details className="review-history"><summary>Resolution history</summary>
            {draft.conflict_resolutions.map((item,i)=><p key={i}><b>{item.title}</b><br/>
              {draft.sources.find(s=>s.id===item.source)?.text} · Revision {item.revision}
            </p>)}
          </details>}
      </section>
    })}
    <ExpectedResults draft={draft} busy={busy} review={review} onDirty={setHasEdits}/>
    <section className="review-group final-review">
      <h3>Final approval</h3>
      <div className="row"><h4>Budget and estimate</h4><button onClick={props.estimate}>Review estimate</button></div>
      {current&&!latest?.estimate?<small>This approved revision has no recorded estimate.</small>:
        <EstimateSummary customer estimate={current&&latest?.estimate?latest.estimate:draft.estimate}/>}
      {current&&latest?<p className="approval-status">Revision {latest.revision} approved on <time dateTime={latest.approved_at}>{new Date(latest.approved_at).toLocaleString()}</time>.</p>:
      <>
        {!eligible&&<PendingDecisions draft={draft} busy={busy} open={props.open} final/>}
        {eligible&&<p>Review revision {draft.revision}. You can see any open questions in Export.</p>}
        <details><summary>Preview this revision</summary><pre>{draft.brief}</pre><h4>Deliverables checklist</h4>
          <pre>{draft.checklist}</pre>{draft.questions&&<><h4>Open questions</h4><pre>{draft.questions}</pre></>}
        </details>
        <label><input type="checkbox" checked={acknowledged} disabled={hasEdits||!eligible||busy}
          onChange={e=>setAcknowledgedRevision(e.target.checked?draft.revision:null)}/>
          {' '}I reviewed the requirements, original wording, expected results and open questions for revision {draft.revision}.</label>
        <button className="primary" disabled={hasEdits||!eligible||!acknowledged||busy} onClick={()=>void review('approve','','',true)}>Approve project brief</button>
      </>}
      {latest&&!current&&<details className="review-history"><summary>Previous approval · revision {latest.revision}</summary>
        <p>Approved <time dateTime={latest.approved_at}>{new Date(latest.approved_at).toLocaleString()}</time></p>
        <pre>{latest.brief}</pre>
      </details>}
    </section>
  </div>
}



export function ExpectedResults({draft,busy,review,onDirty}:Pick<Props,'draft'|'busy'|'review'>&{onDirty?:(v:boolean)=>void}){
  const [checked,setChecked]=useState<number|null>(null);
  const [dirty,setDirty]=useState<Set<string>>(new Set());
  const approved=draft.criteria.filter(c=>c.state==='Reviewed').length;
  const [expanded]=useState(()=>approved<draft.criteria.length);
  useEffect(()=>onDirty?.(dirty.size>0),[dirty,onDirty]);
  if(!draft.criteria.length)return null;
  return <section className="review-group results" id="criteria" tabIndex={-1}>
    <h3>Expected results</h3>
    <p>{draft.criteria.length} included · {approved} confirmed</p>
    {draft.criteria.map((c,i)=><details key={c.row} className="review-item" open={onDirty?expanded:undefined} id={'criterion-'+c.row}>
      <summary>{i+1}. {c.requirement} <span className={'review-state '+(c.state==='Reviewed'?'resolved':'critical')}>
        {onDirty?c.state:c.state==='Reviewed'?'Confirmed':'Draft'}</span></summary>
        <DecisionForm key={c.state+':'+c.text} label="Expected result" initial={c.text}
          button={c.state==='Reviewed'?'Update expected result':'Confirm expected result'}
          changed={value=>setDirty(prev=>{const next=new Set(prev);if(value)next.add(c.row);else next.delete(c.row);return next})}
          busy={busy} save={async text=>{if(await review('criterion',c.row,text))setDirty(prev=>{const next=new Set(prev);next.delete(c.row);return next})}}/>
    </details>)}
      {draft.criteria.some(c=>c.state!=="Reviewed")&&<>
        <label><input type="checkbox" disabled={busy||dirty.size>0} checked={checked===draft.revision}
          onChange={e=>setChecked(e.target.checked?draft.revision:null)}/> I’ve reviewed these results.</label>
        <button disabled={busy||dirty.size>0||checked!==draft.revision}
          onClick={()=>void review('criteria','','',true)}>Confirm all expected results</button>
        {dirty.size>0&&<small>Save edited results before confirming the rest.</small>}
      </>}
  </section>
}
