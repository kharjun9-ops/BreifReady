import {useRef, useState} from 'react';
import type {Draft, Row} from './main';
import './estimate.css';

type Range<T> = {low:T;high:T};
type Complexity = 'simple'|'standard'|'complex';
type Assumptions = {
  currency:string; hourly_rate:string|null; hours_per_week:string|null; shared_setup:Range<string>;
  testing_percent:string; external_charges:string; sequencing_weeks:string; start_date:string|null;
};
type Effort = {
  id:string; text:string; field:string; priority:string|null; complexity:Complexity;
  override:Range<string>|null; source:string; hours:Range<number>|null;
};
type Price = {cost:Range<number>|null; days:Range<number>|null};
type Extra = Price & {key:string; label:string; selected:string|null};
type BudgetPlan = {
  currency:string; amount:string|null; suggested:number|null; previous:string[]; terms:string[];
  fit:'below'|'covers'|'within'|null;
};
export type Estimate = {
  preview:Price & {sample:boolean; extras:Price|null; items:Record<string,Price>; options:Extra[]; budget:BudgetPlan};
  model:string; revision:number; assumptions_version:number; status:string;
  assumptions:Assumptions; items:Effort[]; warnings:string[]; effort:Range<number>|null;
  cost:Range<number>|null; duration:Range<number>|null; client:{budget:string[];deadline:string[]};
  comparison:{budget?:string;deadline?:string}; excluded:string[];
};

type ItemInput = {key:string;complexity:Complexity;hours:Range<string>|null};
export type EstimateInputs = {assumptions:Assumptions;items:ItemInput[]};

function number(value:number, currency?:string){
  return new Intl.NumberFormat(currency==='INR'?'en-IN':undefined,{
    ...(currency?{style:'currency',currency,currencyDisplay:'code'}:{}),
    maximumFractionDigits:1,minimumFractionDigits:0
  }).format(value);
}

function formatted(value:Range<number>|null, unit='', currency?:string){
  if(!value)return 'To be confirmed';
  const bounds=value.low===value.high?number(value.low,currency):
    number(value.low,currency)+' – '+number(value.high,currency);
  return unit?bounds+' '+unit:bounds;
}

export function EstimateSummary({estimate,customer=false}:{estimate:Estimate;customer?:boolean}){
  const {preview}=estimate;
  if(customer&&preview)return <>
    <div className="estimate-metrics">
      <div><small>Your budget</small><strong>{estimate.client.budget.join(' · ')||'To be confirmed'}</strong></div>
      <div><small>{estimate.status==='partial'?'Cost of priced items':'Estimated cost'}</small>
        <strong>{priceRange(preview,estimate.assumptions.currency)}</strong></div>
      <div><small>Time needed</small><strong>{workingDays(preview)}</strong></div>
    </div>
    {preview.sample&&preview.cost&&<small>The rough estimate uses a sample rate. The brief keeps your budget and leaves the final price for your developer to confirm.</small>}
  </>;
  return <div className="estimate-metrics">
    <div><small>Effort</small><strong>{formatted(estimate.effort,'hours')}</strong></div>
    <div><small>Indicative cost</small><strong>{formatted(estimate.cost,'',estimate.assumptions.currency)}</strong></div>
    <div><small>Elapsed duration</small><strong>{formatted(estimate.duration,'weeks')}</strong></div>
  </div>
}

function NumberField({label,value,change,min='0',max,required=false}:{
  label:string; value:string|null; change:(s:string)=>void; min?:string; max?:string; required?:boolean;
}){
  return <label>{label}<input type="number" step="0.01" min={min} max={max} required={required}
    value={value??''} onChange={event=>change(event.target.value)}/></label>
}

type PriorityChange = (id:string,priority:string)=>Promise<void>;

function Priorities({rows,busy,onPriority}:{rows:Row[];busy:boolean;onPriority:PriorityChange}){
  const eligible=rows.filter(row=>
    (row.field==='Features'||row.field==='Deliverables') &&
    (row.status==='Confirmed'||row.status==='Excluded')
  );
  if(!eligible.length)return null;
  return <fieldset className="estimate-fields priorities" disabled={busy}>
    <legend>Feature and deliverable priorities</legend>
    <small>Priorities save immediately. Choose “Won’t have” to leave an item out of this estimate and checklist.</small>
    {eligible.map(row=><label className="priority-row" key={row.id}>
      <span><small>{row.field}{row.status==='Excluded'?' · Excluded':''}</small>{row.quote}</span>
      <select aria-label={'Priority for '+row.field+': '+row.quote}
        value={row.status==='Excluded'?"Won't have":row.priority??''}
        onChange={event=>void onPriority(row.id,event.target.value)}>
        <option value="" disabled>Choose priority</option>
        {['Must have','Should have','Could have',"Won't have"].map(priority=>
          <option key={priority}>{priority}</option>)}
      </select>
    </label>)}
    {eligible.some(row=>row.status==='Excluded')&&
      <small>Changing an excluded item’s priority moves it to Unclear. Confirm it in Requirements to include it again.</small>}
  </fieldset>;
}

type EstimateProps = {
  draft:Draft;
  busy:boolean;
  navigate:(step:'Requirements'|'Approve')=>void;
  onPriority:PriorityChange;
  toggle:(option:Extra)=>Promise<void>;
  saveBudget:(amount:string,currency:string)=>Promise<boolean>;
  save:(data:EstimateInputs)=>Promise<boolean>;
};

function priceRange({cost}:Price,currency:string){
  if(!cost)return 'To be confirmed';
  const money=new Intl.NumberFormat(currency==='INR'?'en-IN':undefined,{
    style:'currency',currency,maximumFractionDigits:0
  });
  return money.format(cost.low)+(cost.high===cost.low?'':' – '+money.format(cost.high));
}

function workingDays(value:Price){
  if(!value.days)return 'To be confirmed';
  const low=Math.ceil(value.days.low), high=Math.ceil(value.days.high);
  return formatted({low,high},low===1&&high===1?'working day':'working days');
}

function ScopeList({items}:{items:Effort[]}){
  const list=(rows:Effort[])=><ul className="included-work">
    {rows.map(item=><li key={item.id}>{item.text}</li>)}
  </ul>;
  return <>
    {list(items.slice(0,3))}
    {items.length>3&&<details>
      <summary>Show {items.length-3} more</summary>
      {list(items.slice(3))}
    </details>}
  </>;
}

type BudgetProps = Pick<EstimateProps,'draft'|'busy'|'saveBudget'>;

function CustomerBudget({draft,busy,saveBudget}:BudgetProps){
  const {budget}=draft.estimate.preview;
  const status=draft.fields.find(field=>field.name==='Budget')?.status;
  const confirmed=status==='Complete'&&budget.amount!==null;
  const skipped=status==='Not applicable';
  const suggested=skipped?null:budget.suggested;
  const value=budget.amount??suggested?.toString();
  const [input,setInput]=useState<string|null>(null);
  const section=useRef<HTMLDivElement>(null);
  const money=new Intl.NumberFormat(budget.currency==='INR'?'en-IN':undefined,{
    style:'currency',currency:budget.currency,minimumFractionDigits:0,maximumFractionDigits:2
  });
  function close(){
    setInput(null);
    section.current?.focus({preventScroll:true});
  }
  async function confirm(amount:string){
    if(await saveBudget(amount,budget.currency))close();
  }
  const note=budget.fit==='covers'?'Your budget covers the estimated cost.':
    budget.fit==='within'?'The final cost could be higher than your budget.':
    budget.fit==='below'?'Your budget is below the estimate. You can still keep it.':
    !budget.amount&&suggested?'This covers the high end of the estimate.':
    budget.currency!==draft.estimate.assumptions.currency?'Your budget and the estimate use different currencies.':null;
  return <div className="customer-budget" ref={section} tabIndex={-1} role="group"
    aria-labelledby={input===null?'budget-heading':undefined}>
    {input===null?<div className="budget-row">
      <div>
        <h3 id="budget-heading">{confirmed?'Budget confirmed':!budget.amount&&suggested?'Suggested budget':'Your budget'}</h3>
        {value&&<strong>{money.format(Number(value))}</strong>}
        {skipped&&<p>Marked as not applicable.</p>}
        {!!budget.previous.length&&<p>{budget.previous.join(' / ')}</p>}
        {!!budget.terms.length&&<p>{budget.terms.join(' / ')}</p>}
        {note&&<p>{note}</p>}
        {!value&&!skipped&&!budget.previous.length&&<p>You can set a spending limit now or decide later.</p>}
      </div>
      <div className="budget-actions">
        {value&&!confirmed&&<button className="primary" disabled={busy} onClick={()=>void confirm(value)}>
          {budget.amount?'Confirm budget':'Use this budget'}
        </button>}
        <button disabled={busy} className={value&&!confirmed?'link':''} onClick={()=>setInput(value??'')}>
          {value||budget.previous.length?'Change budget':'Set a budget'}
        </button>
      </div>
    </div>:<form onSubmit={event=>{event.preventDefault();void confirm(input)}} data-dirty={input!==(value??'')}>
      <label htmlFor="budget-amount">Your budget ({budget.currency})</label>
      <div className="budget-row">
        <input autoFocus id="budget-amount" type="number" inputMode="decimal" required min="0.01" max="1000000000"
          step="0.01" value={input} onChange={event=>setInput(event.target.value)} disabled={busy}
          onKeyDown={event=>{if(event.key==='Escape')close()}}/>
        <div className="budget-actions">
          <button disabled={busy} className="primary">Save budget</button>
          <button disabled={busy} type="button" className="link" onClick={close}>Cancel</button>
        </div>
      </div>
      {suggested&&Number(input)!==suggested&&<button disabled={busy} type="button" className="link"
        onClick={()=>setInput(String(suggested))}>Use suggested {money.format(suggested)}</button>}
      {!!budget.previous.length&&<p>This will replace the previous budget of {budget.previous.join(' / ')}.</p>}
      <p>Changing your budget won’t change the estimated cost.</p>
    </form>}
    {draft.approval.current&&(!confirmed||input!==null)&&<p>Saving a budget will reopen your brief for approval.</p>}
  </div>;
}

function ClientEstimate({draft,busy,toggle,navigate,saveBudget}:BudgetProps & Pick<EstimateProps,'toggle'|'navigate'>){
  const {preview,items,assumptions,comparison}=draft.estimate;
  const [pending,setPending]=useState<string|null>(null);
  async function choose(option:Extra){
    setPending(option.key);
    try{await toggle(option)}finally{setPending(null)}
  }
  const included=items.filter(item=>item.hours);
  const waiting=items.filter(item=>!item.hours);
  const budgetPending=draft.fields.some(field=>field.name==='Budget'&&['Missing','Partial'].includes(field.status));

  const budget=<CustomerBudget draft={draft} busy={busy} saveBudget={saveBudget}/>;
  if(!items.length)return <div className="estimate-empty">
    <h2>What would you like built?</h2>
    <p>Confirm a feature or page in Requirements to see an estimate.</p>
    <button className="primary" onClick={()=>navigate('Requirements')}>View requirements</button>
    {budget}
  </div>;

  const hasNumbers=!!(preview.cost||preview.days);
  const heading=!hasNumbers?'Estimate pending':preview.sample?'Rough estimate':'Your estimate';
  return <>
    <div className="price-card" aria-busy={busy} role="status" aria-atomic="true">
      <h2>{heading}{hasNumbers&&waiting.length>0?' for part of your project':''}</h2>
      {hasNumbers&&<dl>
        <div><dt>Cost</dt><dd>{priceRange(preview,assumptions.currency)}</dd></div>
        <div><dt>Time needed</dt><dd>{workingDays(preview)}</dd></div>
      </dl>}
      <p>{!hasNumbers?'Your developer still needs to confirm the price and timeline.':
        preview.sample?'Based on your choices and a sample rate. Your developer will confirm the final price.':
        !preview.cost?'Your developer still needs to confirm the cost.':
        !preview.days?'Your developer still needs to confirm the timeline.':
        'The final price and timing may change as you confirm the details.'}</p>
      {comparison.deadline&&<p>{comparison.deadline}.</p>}
    </div>
    {budget}
    {!!included.length&&<div className="estimate-included">
      <h3>{hasNumbers?'What’s included':'Your confirmed work'}</h3>
      <ScopeList items={included}/>
      {preview.cost&&<details className="cost-details">
        <summary>See costs by item</summary>
        <p>Highest estimated cost first. Each range includes the testing allowance.
          {preview.sample?' Based on a sample rate of ₹500 per hour.':''}</p>
        <ul>{[...included].sort((a,b)=>(preview.items[b.id].cost?.high??0)-(preview.items[a.id].cost?.high??0))
          .map(item=><li key={item.id}><span>{item.text}</span>
            <b>{priceRange(preview.items[item.id],assumptions.currency)}</b></li>)}</ul>
        {(Number(assumptions.shared_setup.high)>0||Number(assumptions.external_charges)>0)&&
          <small>Shared setup and external charges are added once to the total.</small>}
      </details>}
    </div>}
    {!!waiting.length&&<div className="estimate-waiting">
      <h3>{hasNumbers?'Not yet included in the price':'Waiting for a price'}</h3>
      <ScopeList items={waiting}/>
      <p>Your developer needs to price this work to complete the estimate.</p>
    </div>}
    <div className="estimate-next">
      {!!preview.options.length&&<details className="optional-work">
        <summary>Optional features</summary>
        <fieldset disabled={busy} className="feature-options">
          <legend>Choose any extras you want. Changes save automatically.</legend>
          {preview.options.map(option=><label key={option.key}>
            <input type="checkbox" aria-label={option.label}
              checked={pending===option.key?!option.selected:!!option.selected}
              onChange={()=>void choose(option)}/>
            <span>{option.label}</span>
            <small>{option.selected?'Included':option.cost?'+ '+priceRange(option,assumptions.currency):'Price pending'}</small>
          </label>)}
        </fieldset>
      </details>}
      <button className={budgetPending?'':'primary'} disabled={busy} onClick={()=>navigate('Approve')}>Continue to approval</button>
    </div>
  </>;
}

export function Estimates({draft,busy,onPriority,save,saveBudget,toggle,navigate}:EstimateProps){
  const estimate=draft.estimate;
  const [assumptions,setAssumptions]=useState(estimate.assumptions);
  // Scope edits can add or remove rows while rate and effort edits are still unsaved.
  const [edits,setEdits]=useState<Record<string,ItemInput>>({});
  const changed=JSON.stringify(assumptions)!==JSON.stringify(estimate.assumptions) ||
    estimate.items.some(item=>{
      const edit=edits[item.id];
      return edit&&(edit.complexity!==item.complexity || JSON.stringify(edit.hours)!==JSON.stringify(item.override));
    });
  function inputFor(item:Effort):ItemInput{
    return edits[item.id]??{key:item.id,complexity:item.complexity,hours:item.override};
  }
  const [error,setError]=useState('');
  function update<K extends keyof Assumptions>(key:K,value:Assumptions[K]){
    setAssumptions(previous=>({...previous,[key]:value}));
  }
  function changeItem(item:Effort,patch:Partial<ItemInput>){
    const updated={...inputFor(item),...patch};
    setEdits(previous=>({...previous,[item.id]:updated}));
  }
  async function submit(){
    setError('');
    const onlyOverrides=estimate.items.map(inputFor).filter(item=>item.complexity!=='standard'||item.hours);
    if(Number(assumptions.shared_setup.low)>Number(assumptions.shared_setup.high)||
      onlyOverrides.some(item=>item.hours&&Number(item.hours.low)>Number(item.hours.high))){
      setError('Minimum hours must be at or below maximum hours.');return;
    }
    await save({assumptions:{...assumptions,hourly_rate:assumptions.hourly_rate||null,
      hours_per_week:assumptions.hours_per_week||null,start_date:assumptions.start_date||null},
      items:onlyOverrides});
  }
  return <div className="estimate-workspace">
    <ClientEstimate draft={draft} busy={busy} toggle={toggle} navigate={navigate} saveBudget={saveBudget}/>
    <details className="developer-estimate">
    <summary>Developer settings and priorities</summary>
    {estimate.preview.sample&&<p>Example pricing uses ₹500 per hour and 25 productive hours per week. Enter the team’s own assumptions below to replace it.</p>}
    <div className="row"><h3>Estimate details</h3><span className="review-state">{estimate.status==='complete'?'Indicative':
      estimate.status==='partial'?'Partial scope':estimate.status==='conditional'?'Conditional':'Estimate pending'}</span></div>
    <p>Enter your hourly rate and weekly hours to estimate the work you’ve confirmed. Check these ranges with your developer before committing.</p>
    <EstimateSummary estimate={estimate}/>
    <small>Saved estimate · Model {estimate.model} · Assumptions v{estimate.assumptions_version} · Revision {estimate.revision}</small>
    {!!estimate.warnings.length&&<ul className="estimate-notes">{estimate.warnings.map(message=><li key={message}>{message}</li>)}</ul>}
    <section><h3>Client constraints</h3>
      <div className="estimate-grid">
        {(['budget','deadline'] as const).map(key=><div key={key}><b>{key==='budget'?'Client budget':'Requested deadline'}</b>
          <p>{estimate.client[key].join(' / ')||'To be confirmed'}</p>
          {estimate.comparison[key]&&<small>{estimate.comparison[key]}</small>}</div>)}
      </div>
      <small>Budget comparisons use an amount in the estimate currency. Deadline comparisons use a full date and a project start date.</small>
    </section>
    <Priorities rows={draft.rows} busy={busy} onPriority={onPriority}/>
    <form data-unsaved={changed} onSubmit={event=>{event.preventDefault();void submit()}}>
      <fieldset className="estimate-fields" disabled={busy}>
        <legend>Editable assumptions</legend>
        <div className="estimate-grid">
          <label>Currency<select value={assumptions.currency} onChange={e=>update('currency',e.target.value)}>
            {['INR','USD','EUR','GBP','CAD','AUD'].map(currency=><option key={currency}>{currency}</option>)}
          </select></label>
          <NumberField label="Hourly rate" value={assumptions.hourly_rate} min="0.01" max="1000000" change={s=>update('hourly_rate',s)}/>
          <NumberField label="Productive hours per week" value={assumptions.hours_per_week} min="0.01" max="168" change={s=>update('hours_per_week',s)}/>
          <label>Project start date<input type="date" min="1900-01-01" max="2300-12-31"
            value={assumptions.start_date??''} onChange={e=>update('start_date',e.target.value)}/></label>
          <NumberField label="Shared setup minimum hours" value={assumptions.shared_setup.low} max="100000" required
            change={low=>update('shared_setup',{...assumptions.shared_setup,low})}/>
          <NumberField label="Shared setup maximum hours" value={assumptions.shared_setup.high} max="100000" required
            change={high=>update('shared_setup',{...assumptions.shared_setup,high})}/>
          <NumberField label="Testing and revision allowance (%)" value={assumptions.testing_percent} max="100" required change={s=>update('testing_percent',s)}/>
          <NumberField label="Known external charges" value={assumptions.external_charges} max="1000000000" required change={s=>update('external_charges',s)}/>
          <NumberField label="Dependency and waiting time (weeks)" value={assumptions.sequencing_weeks} max="260" required
            change={s=>update('sequencing_weeks',s)}/>
        </div>
        <small>Shared setup is counted once. The testing allowance adds effort. Waiting time extends elapsed duration and does not add billable hours.</small>
      </fieldset>
      <fieldset className="estimate-fields" disabled={busy}>
        <legend>Effort by scope item</legend>
        <small>Catalogue ranges are planning assumptions. Use a custom range if work overlaps or the baseline does not fit.</small>
        {estimate.items.length===0&&<p>Confirmed features and deliverables will appear here.</p>}
        {estimate.items.map(item=>{
          const edit=inputFor(item);
          return <section className="effort-item" key={item.id}>
            <div className="row"><small>{item.field}{item.priority?' · '+item.priority:''}</small><b>{formatted(item.hours,'hours')}</b></div>
            <h3>{item.text}</h3><small>{item.source}</small>
            <div className="estimate-grid">
              <label>Complexity<select disabled={Boolean(edit.hours)} value={edit.complexity}
                onChange={e=>changeItem(item,{complexity:e.target.value as Complexity})}>
                <option value="simple">Simple</option><option value="standard">Standard</option><option value="complex">Complex</option>
              </select></label>
              <label className="custom-range"><input type="checkbox" checked={Boolean(edit.hours)} onChange={e=>changeItem(item,{
                hours:e.target.checked?{low:item.hours?.low.toString()??'',high:item.hours?.high.toString()??''}:null
              })}/> Use custom effort range</label>
              {edit.hours&&<>
                <NumberField label="Minimum hours" value={edit.hours.low} max="100000" required
                  change={low=>changeItem(item,{hours:{low,high:edit.hours!.high}})}/>
                <NumberField label="Maximum hours" value={edit.hours.high} max="100000" required
                  change={high=>changeItem(item,{hours:{low:edit.hours!.low,high}})}/>
              </>}
            </div>
          </section>
        })}
        {!!estimate.excluded.length&&<details><summary>Excluded scope</summary><ul>{estimate.excluded.map(text=><li key={text}>{text}</li>)}</ul></details>}
      </fieldset>
      {error&&<p role="alert" className="block">{error}</p>}
      <button className="primary" disabled={busy}>Save assumptions and recalculate</button>
    </form>
    </details>
  </div>;
}

export function DownloadBrief({draft,onExport}:{draft:Draft;onExport:()=>void}){
  const [appendix,setAppendix]=useState(true), [busy,setBusy]=useState(false), [notice,setNotice]=useState('');
  async function download(){
    setBusy(true);
    setNotice('');
    try{
      const direction=draft.approval.current?draft.approval.latest?.visuals:draft.visuals;
      const slides=appendix&&direction?.approved?direction.slides??[]:[];
      const query=new URLSearchParams({revision:String(draft.revision),appendix:String(appendix)});
      if(slides.length)query.set('layout_pages',String(slides.length));
      const response=await fetch('/api/brief.pdf?'+query);
      if(!response.ok){
        const error=await response.json().catch(()=>({}));
        throw Error(typeof error.detail==='string'?error.detail:'Could not prepare the PDF. Try again.');
      }
      let blob=await response.blob();
      if(blob.type!=='application/pdf')throw Error('The server did not return a PDF.');
      if(slides.length){
        if(Number(response.headers.get('X-BriefReady-Layouts'))!==slides.length)
          throw Error('Reload the workspace to export the saved page designs.');
        const {addDesigns}=await import('./designPdf');
        blob=await addDesigns(blob,draft.directions,slides,
          page=>setNotice('Preparing design '+page+' of '+slides.length+'…'));
      }
      const url=URL.createObjectURL(blob);
      const link=document.createElement('a');
      link.href=url;
      link.download=response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1]??'BriefReady.pdf';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(()=>URL.revokeObjectURL(url),30000);
      setNotice('PDF ready.');
      onExport();
    }catch(error){setNotice((error as Error).message)}
    finally{setBusy(false)}
  }
  return <section className="pdf-export"><h3>PDF export</h3>
    <div className="actions">
      <button type="button" className="primary" disabled={busy} onClick={()=>void download()}>{busy?'Preparing PDF…':'Download PDF'}</button>
      <label><input type="checkbox" disabled={busy} checked={appendix} onChange={event=>setAppendix(event.target.checked)}/> Include detailed appendix</label>
    </div>
    <small>{appendix?'Executive summary, full brief, estimate details and confirmed page designs and references.':'One-page executive summary.'}</small>
    {notice&&<p role="status">{notice}</p>}
  </section>;
}

