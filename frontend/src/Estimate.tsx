import {useState} from 'react';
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
export type Estimate = {
  preview:Price & {sample:boolean; extras:Price|null; items:Record<string,Price>; options:Extra[]};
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

export function EstimateSummary({estimate}:{estimate:Estimate}){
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
      <small>Changing an excluded item’s priority moves it to Unclear. Confirm it in Review to include it again.</small>}
  </fieldset>;
}

type EstimateProps = {
  draft:Draft;
  busy:boolean;
  onPriority:PriorityChange;
  toggle:(option:Extra)=>Promise<void>;
  save:(data:EstimateInputs)=>Promise<boolean>;
};

function ClientEstimate({draft,busy,toggle}:Pick<EstimateProps,'draft'|'busy'|'toggle'>){
  const {preview,items,assumptions}=draft.estimate;
  const [pending,setPending]=useState<string|null>(null);
  async function choose(option:Extra){
    setPending(option.key);
    try{await toggle(option)}finally{setPending(null)}
  }
  const included=items.filter(item=>!preview.options.some(o=>o.selected===item.id));
  const partial=items.some(item=>!item.hours);
  const money=new Intl.NumberFormat(assumptions.currency==='INR'?'en-IN':undefined,{
    style:'currency',currency:assumptions.currency,maximumFractionDigits:0
  });
  function cost(value:Price){
    const range=value.cost;
    if(!range)return 'Cost pending';
    return money.format(range.low)+(range.high===range.low?'':' – '+money.format(range.high));
  }
  function time(value:Price){
    return value.days?formatted(value.days,value.days.high===1&&value.days.low===1?'working day':'working days'):'Time pending';
  }
  return <>
    <h2>What will it cost?</h2>
    <p>{preview.options.length?'Selecting a feature saves it to your brief and updates the estimate.':'Based on your confirmed features and deliverables.'}</p>
    <div className="price-layout">
      <div>
        <h3>Included in your project</h3>
        {!included.length&&<p>Confirm your project details in Review to see an estimate.</p>}
        {included.map(item=><div className="price-row" key={item.id}>
          <span>{item.text}</span>
          <small>{item.hours?cost(preview.items[item.id])+' · '+time(preview.items[item.id]):'Needs team review'}</small>
        </div>)}
        {!!preview.options.length&&<fieldset disabled={busy} className="feature-options">
          <legend>Optional features</legend>
          {preview.options.map(option=><label key={option.key} className="price-row">
            <span><input type="checkbox" aria-label={option.label} checked={pending===option.key?!option.selected:!!option.selected}
              onChange={()=>void choose(option)}/>{option.label}</span>
            <small>{option.cost?'+':''}{cost(option)} · {option.days?'+':''}{time(option)}</small>
          </label>)}
        </fieldset>}
      </div>
      <div>
        <div className="price-card" aria-busy={busy} role="status" aria-live="polite" aria-atomic="true">
          <span>{preview.sample?'Example estimate':'Your estimate'}{partial?' · Partial':''}</span>
          <strong>{cost(preview)}</strong>
          <span>{time(preview)}</span>
          {preview.extras&&<div>Selected extras<br/>{cost(preview.extras)} · {time(preview.extras)}</div>}
        </div>
        <p className="price-note">{preview.sample?'Example only. The team must set rates and timing for these figures to appear in the brief.':'Planning estimate only. Timing assumes a five-day working week.'}</p>
        {partial&&<p className="block">Items needing team review are left out of this total.</p>}
        {!!draft.blockers.length&&<small>Open decisions may change the estimate.</small>}
      </div>
    </div>
  </>;
}

export function Estimates({draft,busy,onPriority,save,toggle}:EstimateProps){
  const estimate=draft.estimate;
  const [assumptions,setAssumptions]=useState(estimate.assumptions);
  // Scope edits can add or remove rows while rate and effort edits are still unsaved.
  const [edits,setEdits]=useState<Record<string,ItemInput>>({});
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
    <ClientEstimate draft={draft} busy={busy} toggle={toggle}/>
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
    <form onSubmit={event=>{event.preventDefault();void submit()}}>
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
      const response=await fetch('/api/brief.pdf?revision='+draft.revision+'&appendix='+appendix);
      if(!response.ok){
        const error=await response.json().catch(()=>({}));
        throw Error(typeof error.detail==='string'?error.detail:'Could not prepare the PDF. Try again.');
      }
      const blob=await response.blob();
      if(blob.type!=='application/pdf')throw Error('The server did not return a PDF.');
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
      <label><input type="checkbox" checked={appendix} onChange={event=>setAppendix(event.target.checked)}/> Include detailed appendix</label>
    </div>
    <small>{appendix?'Executive summary, full brief, estimate details and any approved design references.':'One-page executive summary.'}</small>
    {notice&&<p role="status">{notice}</p>}
  </section>;
}

