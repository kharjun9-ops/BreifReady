import type {Draft, Row} from './main';
import {blockerLabel} from './Progress';
import './pending.css';

export type Destination =
  | {step:'Clarify'; question:string; revision:number}
  | {step:'Requirements'; field:string; row?:Row}
  | {step:'Approve'; section:string};

function destination(draft:Draft, name:string):Destination {
  const finding=draft.validation.find(f=>f.title===name&&f.critical&&!f.resolved);
  const question=draft.interview.find(q=>finding?q.id===finding.id:(q.topic===name||q.field===name));
  if(question)return {step:'Clarify',question:question.id,revision:draft.revision};

  if(finding){
    if(finding.category==='Evidence'){
      const row=draft.rows.find(r=>r.id===finding.rows[0]);
      if(row)return {step:'Requirements',field:row.field,row};
    }
    return {step:'Approve',section:'finding-'+finding.id};
  }
  if(name==='Acceptance criteria review'){
    const next=draft.criteria.find(c=>c.state!=='Reviewed');
    return {step:'Approve',section:next?'criterion-'+next.row:'criteria'};
  }
  // A draft without any checklist items needs a new feature or deliverable.
  const field=draft.fields.find(f=>f.name===name)?.name??
    (draft.fields.some(f=>f.name==='Features'&&f.status==='Not applicable')?'Deliverables':'Features');
  return {step:'Requirements',field};
}

type Props={draft:Draft; busy:boolean; open:(target:Destination)=>void; final?:boolean};

export function PendingDecisions({draft,busy,open,final=false}:Props){
  if(!draft.blockers.length)return null;
  const items=draft.blockers.map(name=>({label:blockerLabel(name),target:destination(draft,name)}));
  const approvalOnly=items.every(item=>item.target.step==='Approve');
  return <div className="block pending-decisions">
    <b>{final?'Resolve these items before approval':approvalOnly?'Pending approval decisions':'Needs clarification'}</b>
    <p>{approvalOnly?'Select an item to open it in Approve.':'Select an item to go to the step where you can resolve it.'}</p>
    <ul>{items.map(({label,target})=><li key={label}>
      <button type="button" disabled={busy} onClick={()=>open(target)}>
        <span>{label}</span>
        <span className="pending-step">{target.step}
          <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M3 10h14m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.7"
              strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </span>
      </button>
    </li>)}</ul>
  </div>;
}
