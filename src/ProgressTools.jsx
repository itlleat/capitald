import React, { useEffect, useState } from 'react';
import { compareStrategies } from './strategies.js';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const checklistItems = [
  { id: 'list-debts', label: 'Make a list of what you owe', help: 'Add the debts you know about below. You can come back to the rest.' },
  { id: 'check-bills', label: 'Check for overdue bills and deadlines', help: 'Look for past-due notices or court papers.' },
  { id: 'choose-next-step', label: 'Choose one small next step', help: 'Pick something manageable to do this week.' },
];

export function Checklist({ request }) {
  const [data, setData] = useState(null);
  const [action, setAction] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    request('/checklist').then(result => { if (active) setData(result); }).catch(error => { if (active) setError(`Could not load your checklist: ${error.message}`); });
    return () => { active = false; };
  }, [request]);

  async function save(path, method, body) {
    setError('');
    setBusy(true);
    try {
      await request(path, { method, body: body && JSON.stringify(body) });
      try {
        setData(await request('/checklist'));
      } catch (error) {
        setData(null);
        throw new Error(`Your change was saved, but the checklist could not be refreshed: ${error.message} Reload to try again.`);
      }
      return true;
    } catch (error) {
      setError(error.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function savePlan(event) {
    event.preventDefault();
    if (await save('/weekly-plan', 'PUT', { action, dueDate, completed: false })) {
      setAction('');
      setDueDate('');
    }
  }

  async function toggleItem(item, checked) {
    setData({ ...data, completed: checked ? [...data.completed, item] : data.completed.filter(id => id !== item) });
    if (!await save(`/checklist/${item}`, 'PUT', { completed: checked })) setData(null);
  }

  async function togglePlan(checked) {
    const plan = { ...data.plan, completed: checked };
    setData({ ...data, plan });
    if (!await save('/weekly-plan', 'PUT', plan)) setData(null);
  }

  return (
    <div className="progress-panel checklist-panel">
      <div className="progress-panel-heading"><div><div className="eyebrow">A GENTLE START</div><h3>Your starting checklist</h3></div>{data && <span>{data.completed.length} of {checklistItems.length} complete</span>}</div>
      <p>You don’t need to do everything today. Start with what feels manageable.</p>
      <a className="text-link" href="#urgent-help">Need help with an urgent situation? <span aria-hidden="true">→</span></a>
      {error && <div className="account-error" role="alert">{error}</div>}
      {data ? <>
        <div className="checklist-items">{checklistItems.map(item => <label className="checklist-item" key={item.id}><input type="checkbox" checked={data.completed.includes(item.id)} disabled={busy} onChange={event => toggleItem(item.id, event.target.checked)} /><span><strong>{item.label}</strong><small>{item.help}</small></span></label>)}</div>
        <div className="weekly-plan">
          <h4>Your next action</h4>
          {data.plan && <div className="saved-action"><label><input type="checkbox" checked={data.plan.completed} disabled={busy} onChange={event => togglePlan(event.target.checked)} /> <span>{data.plan.action}</span></label><small>{data.plan.completed ? 'Completed' : 'Planned for'} {new Date(`${data.plan.dueDate}T12:00:00`).toLocaleDateString()}</small><button type="button" className="plain-button" disabled={busy} onClick={() => save('/weekly-plan', 'DELETE')}>Remove</button></div>}
          <form onSubmit={savePlan} className="weekly-form"><label htmlFor="next-action">{data.plan ? 'Replace with a new action' : 'What will you do next?'}</label><input id="next-action" maxLength="160" placeholder="e.g. Call my credit card company" value={action} onChange={event => setAction(event.target.value)} required /><label htmlFor="action-date">Plan to do it by</label><input id="action-date" type="date" value={dueDate} onChange={event => setDueDate(event.target.value)} required /><button className="button button-dark" disabled={busy}>Save next action</button></form>
        </div>
      </> : <p>{error ? 'Your checklist is unavailable. Reload the page to try again.' : 'Loading your checklist…'}</p>}
    </div>
  );
}

export function PayoffComparison({ debts }) {
  const [budget, setBudget] = useState('');
  const [result, setResult] = useState(null);
  useEffect(() => { setResult(null); }, [debts]);
  function submit(event) {
    event.preventDefault();
    setResult(compareStrategies(debts, Math.round(Number(budget) * 100)));
  }
  return (
    <div className="progress-panel comparison-panel">
      <div className="eyebrow">EXPLORE YOUR OPTIONS</div><h3>Compare payoff approaches</h3>
      <p>Enter an APR and minimum payment on each active debt below, then choose a total monthly amount you can put toward all debts.</p>
      <form className="comparison-form" onSubmit={submit}><label htmlFor="payoff-budget">Total monthly debt budget ($)</label><div><input id="payoff-budget" type="number" min="0.01" max="1000000000" step="0.01" inputMode="decimal" value={budget} onChange={event => { setBudget(event.target.value); setResult(null); }} required /><button className="button button-dark">Compare approaches</button></div></form>
      {result?.error && <p className="comparison-error" role="alert">{result.error}</p>}
      {result && !result.error && <div className="strategy-grid">{[['snowball', 'Smallest balance first'], ['avalanche', 'Highest interest first']].map(([key, title]) => {
        const strategy = result[key];
        return <div className="strategy-card" key={key}><h4>{title}</h4><p>{key === 'snowball' ? 'Focus extra money on the smallest remaining balance.' : 'Focus extra money on the highest APR.'}</p>{strategy.incomplete ? <strong>Payoff not reached within 100 years.</strong> : <><strong>{strategy.months} {strategy.months === 1 ? 'month' : 'months'}</strong><span>Estimated interest: {money.format(strategy.interestCents / 100)}</span><small>Payoff order: {strategy.payoffOrder.join(' → ')}</small></>}</div>;
      })}</div>}
      <p className="comparison-disclaimer">Estimates assume fixed APRs and minimums, monthly interest rounded to cents, no fees or new charges, and a fixed total budget. Money above the minimums is directed to one debt at a time; unused payments roll over. Actual creditor terms, changing minimums, and payment timing can change results. This isn’t financial advice.</p>
    </div>
  );
}

export function ProgressSummary({ debts }) {
  const start = debts.reduce((sum, debt) => sum + debt.startingCents, 0);
  const current = debts.reduce((sum, debt) => sum + debt.history[0].balanceCents, 0);
  const reduction = start - current;
  const percent = start ? Math.max(0, Math.min(100, Math.floor(reduction / start * 100))) : 0;
  const milestone = [100, 75, 50, 25].find(value => percent >= value);
  if (!debts.length) return null;
  return <div className="progress-overview"><div><strong>{reduction >= 0 ? 'Balance reduced' : 'Balance increased'} by {money.format(Math.abs(reduction) / 100)}</strong><span>Compared with the starting balances of debts currently tracked.</span></div><div className="progress-track" role="progressbar" aria-label="Balance reduction" aria-valuemin="0" aria-valuemax="100" aria-valuenow={percent}><span style={{ width: `${percent}%` }} /></div><p>{milestone ? `${milestone}% milestone reached — every step counts.` : 'Your first milestone is a 25% balance reduction.'}</p></div>;
}
