import {useState} from 'react';
import type {Draft} from './main';
import './progress.css';

const steps = ['Describe', 'Requirements', 'Clarify', 'Design', 'Review', 'Estimate', 'Approve', 'Export'] as const;
export type Step = typeof steps[number];

export function fieldLabel(name:string){
  return name === 'Acceptance criteria' ? 'How we’ll know it’s complete' : name;
}

export function blockerLabel(name:string){
  if(name === 'Evidence needs review')return 'Check the original wording';
  if(name === 'Acceptance criteria review')return 'Check how each feature should work';
  return name;
}

function completedSteps(draft:Draft, exported:boolean):Record<Step,boolean>{
  const design = draft.fields.find(field => field.name === 'Design');
  const budget = draft.fields.find(field => field.name === 'Budget');
  const {preview} = draft.estimate;
  const budgetReviewed = budget?.status === 'Not applicable' ||
    (budget?.status === 'Complete' && preview.budget.amount !== null);
  return {
    Describe: true,
    Requirements: draft.fields.some(field => field.status === 'Complete')
      && !draft.rows.some(row => row.status === 'Unclear')
      && !draft.validation.some(issue => issue.category === 'Evidence'),
    Clarify: draft.interview.length === 0,
    Design: draft.visuals.approved || design?.status === 'Complete' || design?.status === 'Not applicable',
    Review: !draft.blockers.length,
    Estimate: Boolean(preview.cost && preview.days && draft.estimate.status !== 'partial' &&
      (!preview.sample || budgetReviewed)),
    Approve: draft.approval.current,
    Export: exported,
  };
}

type Props = {
  draft:Draft|null;
  current:Step;
  exported:boolean;
  showGuide:boolean;
  navigate:(step:Step)=>void;
};

export function Progress({draft,current,exported,navigate,showGuide}:Props){
  const [expanded,setExpanded] = useState(false);
  const next = steps[steps.indexOf(current)+1];
  const guidance:Record<Step,string> = {
    Describe:'Read your original request.',
    Requirements:'Check the details and correct anything we missed.',
    Clarify:'Topics finish automatically as you answer. You can edit your replies anytime.',
    Design:'Choose a style, customise each page and save your choices.',
    Review:'Check what belongs in your project.',
    Estimate:'Check how your choices affect cost and delivery time.',
    Approve:'Check the requirements before approving this revision.',
    Export:'Copy your brief or download a PDF to share.'
  };
  const done = draft && completedSteps(draft,exported);
  return <div className="progress">
    <div className="progress-title">
      <div>
        {draft && <h1>Project brief</h1>}
        <small>Step {steps.indexOf(current)+1} of {steps.length} · {current}</small>
      </div>
      {draft && <button className="score-toggle" aria-expanded={expanded} aria-controls="score-details"
        onClick={()=>setExpanded(!expanded)}>
        Project completeness <strong>{draft.score === null ? 'Unscored' : draft.score+'%'}</strong>
        <span aria-hidden="true">⌄</span>
      </button>}
    </div>
    {draft && <div id="score-details" hidden={!expanded}>
      <p>Clear answers earn full points once you’ve resolved any follow-up questions and checks. Partial topics earn half their points. Topics that don’t apply are left out.</p>
      {draft.fields.map(field=><div className="line" key={field.name}>
        <span>{fieldLabel(field.name)} <small>{field.status}</small>
          {field.name==='Budget'&&current!=='Estimate'&&['Missing','Partial'].includes(field.status)&&
            <button className="link" onClick={()=>{setExpanded(false);navigate('Estimate')}}>Review budget</button>}
        </span>
        <b>{field.status==='Not applicable'?'Excluded from score':(field.weight*field.value)+' / '+field.weight}</b>
      </div>)}
    </div>}
    <nav className="steps" aria-label="Project steps">
      <ol>
        {steps.map((step,index)=>{
          const complete = done?.[step];
          return <li key={step}>
            <button type="button" aria-current={current===step?'step':undefined}
              aria-controls={draft?'workspace-panel':undefined}
              aria-description={complete?'Complete':undefined}
              disabled={!draft} onClick={()=>{setExpanded(false);navigate(step)}}>
              <span aria-hidden="true" className="step-marker">{index+1}{complete&&<b className="done-tick">✓</b>}</span>
              {step}
            </button>
          </li>;
        })}
      </ol>
    </nav>
    {draft && showGuide && <div className="guide">
      <span>{guidance[current]}</span>
      {next && <button className="primary" onClick={()=>navigate(next)}>Next · {next} →</button>}
    </div>}
  </div>;
}
