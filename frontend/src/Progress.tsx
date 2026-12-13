import {useState} from 'react';
import type {Draft, Row} from './main';
import './progress.css';

export const stepLabels = {
  Review: 'Your details',
  Clarify: 'Questions',
  Design: 'Design ideas',
  Readiness: 'What’s left',
  Estimate: 'Cost & time',
  Approve: 'Approve brief',
  Export: 'Copy or save',
};
export type Step = keyof typeof stepLabels;
const steps = Object.keys(stepLabels) as Step[];

const guidance:Record<Step,string> = {
  Review: 'Select a detail to check the wording or make a correction.',
  Clarify: 'Answer one question at a time. You can save a question for later.',
  Design: 'Choose how the project should look and confirm the details you like.',
  Readiness: 'See which details are missing and which ones still need a decision.',
  Estimate: 'Choose what matters most and estimate the cost and time.',
  Approve: 'Check what the team will build before you approve the brief.',
  Export: 'Copy your brief or download it as a PDF. You can share a draft, too.',
};

export function fieldLabel(draft:Draft, name:string){
  return draft.fields.find(field=>field.name===name)?.label ?? name;
}

function completedSteps(draft:Draft, exported:boolean):Record<Step,boolean>{
  const design = draft.fields.find(field => field.name === 'Design');
  return {
    Review: draft.fields.some(field => field.status === 'Complete')
      && !draft.rows.some(row => row.status === 'Unclear')
      && !draft.validation.some(issue => issue.category === 'Evidence'),
    Clarify: draft.interview.length === 0,
    Design: draft.visuals.approved || design?.status === 'Complete' || design?.status === 'Not applicable',
    Readiness: draft.score === 100 && !draft.blockers.length,
    Estimate: Boolean(draft.estimate.cost && draft.estimate.duration && draft.estimate.status !== 'partial'),
    Approve: draft.approval.current,
    Export: exported,
  };
}

function ScoreDetails({draft}:{draft:Draft}){
  return <div className="score-breakdown">
    <p>Your score shows how much of the brief is filled in. Some topics are worth more points. Partly filled topics earn half points. We leave out topics that don’t apply.</p>
    {draft.fields.map(field=><div className="line" key={field.name}>
      <span>{field.label} <small>{field.status==='Partial'?'Needs confirmation':field.status}</small></span>
      <b>{field.status==='Not applicable'?'Skipped':(field.weight*field.value)+' / '+field.weight}</b>
    </div>)}
  </div>;
}

type Navigate = (step:Step)=>void;

export function RemainingDetails({draft,navigate,edit}:{draft:Draft;navigate:Navigate;edit:(row?:Row,name?:string)=>void}){
  const open = draft.fields.filter(field=>field.status==='Partial'||field.status==='Missing');
  return <>
    <h2>What’s left to confirm</h2>
    <p>{open.length?'You can fill in the gaps now or share a draft and come back later.':'All topics have been checked. Review any remaining decisions before you approve the brief.'}</p>
    {open.map(field=>{
      const needsReview = field.name==='Acceptance criteria' && draft.criteria.some(c=>c.state!=='Reviewed');
      const rows = draft.rows.filter(row=>row.field===field.name && row.status!=='Excluded');
      function reviewTopic(){
        if(needsReview)navigate('Approve');
        else if(rows.length>1)navigate('Review');
        else edit(rows[0],field.name);
      }
      return <button className="item" key={field.name} onClick={reviewTopic}>
        {field.label}
        <small>{needsReview?'Check expected results':rows.length?'Check details':'Add missing details'} →</small>
      </button>;
    })}
    {!!draft.blockers.length && <section>
      <h3>Before you can approve</h3>
      <ul>{draft.blockers.map(item=><li key={item}>{item}</li>)}</ul>
      <button onClick={()=>navigate('Approve')}>Review these items →</button>
    </section>}
    <section><h3>How we calculate your score</h3><ScoreDetails draft={draft}/></section>
  </>;
}

type Props = {
  draft:Draft;
  current:Step;
  exported:boolean;
  showGuide:boolean;
  navigate:Navigate;
};

export function Progress({draft,current,exported,navigate,showGuide}:Props){
  const [expanded,setExpanded] = useState(false);
  const position = steps.indexOf(current);
  const next = steps[position+1];
  const done = completedSteps(draft,exported);
  const completed = steps.filter(step=>done[step]).length;
  function goTo(step:Step){
    setExpanded(false);
    navigate(step);
  }
  return <div className="progress">
    <div className="progress-title">
      <div>
        <h1>Project brief</h1>
        <small>Step {position+1} of {steps.length}<span> · {stepLabels[current]}</span></small>
      </div>
      <button className="score-toggle" aria-expanded={expanded} aria-controls="score-details"
        onClick={()=>setExpanded(!expanded)}>
        <span>Brief score</span> <strong>{draft.score === null ? 'Unscored' : draft.score+'%'}</strong>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16"><path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2"/></svg>
      </button>
    </div>
    <div id="score-details" hidden={!expanded}><ScoreDetails draft={draft}/></div>
    <nav className="steps" aria-label="Project steps">
      <ol>
        {steps.map((step,index)=>{
          const complete = done[step];
          return <li key={step} data-complete={complete}>
            <button type="button" aria-current={current===step?'step':undefined}
              aria-controls="workspace-panel"
              aria-description={complete?'Complete':undefined}
              onClick={()=>goTo(step)}>
              <span aria-hidden="true" className="step-marker">
                {complete?<svg viewBox="0 0 24 24" width="22" height="22" fill="none">
                  <path d="m5 12 4.5 4.5L19 7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>:index+1}
              </span>
              <span>{stepLabels[step]}</span>
            </button>
          </li>;
        })}
      </ol>
    </nav>
    <div className="guide">
      <div>
        <small role="status">{completed} of {steps.length} steps complete</small>
        {showGuide && <div>{guidance[current]}</div>}
      </div>
      {showGuide && next && <button className="primary" onClick={()=>goTo(next)}>Next · {stepLabels[next]} →</button>}
    </div>
  </div>;
}
