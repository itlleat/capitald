import React, { useEffect, useState } from 'react';
import { ArrowRight, LockKeyhole, Plus } from 'lucide-react';
import { Checklist, PayoffComparison, ProgressSummary } from './ProgressTools.jsx';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    });
  } catch (error) {
    throw new Error('Unable to reach the server. Check your connection and try again.', { cause: error });
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const error = new Error(data?.error || `Request failed (${response.status}). Please try again.`);
    error.status = response.status;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}

function BalanceForm({ debt, onSave, onSaveTerms, onDelete, busy }) {
  const [balance, setBalance] = useState('');
  const [apr, setApr] = useState(debt.aprBasisPoints === null ? '' : String(debt.aprBasisPoints / 100));
  const [minimum, setMinimum] = useState(debt.minimumCents === null ? '' : String(debt.minimumCents / 100));
  async function submit(event) {
    event.preventDefault();
    if (await onSave(debt.id, balance)) setBalance('');
  }

  const current = debt.history[0].balanceCents;
  const change = debt.startingCents - current;
  return (
    <article className="debt-card">
      <div className="debt-card-header"><div><h4>{debt.name}</h4><span>Starting balance: {money.format(debt.startingCents / 100)}</span></div><div className="debt-current"><span>Current balance</span><strong>{money.format(current / 100)}</strong></div></div>
      <p className="debt-change">{change >= 0 ? 'Balance reduced by' : 'Balance increased by'} {money.format(Math.abs(change) / 100)} since you started tracking.</p>
      <form className="balance-update" onSubmit={submit}>
        <label htmlFor={`balance-${debt.id}`}>New balance</label>
        <div className="balance-actions"><div className="input-wrap"><span aria-hidden="true">$</span><input id={`balance-${debt.id}`} type="number" min="0" max="1000000000" step="0.01" inputMode="decimal" placeholder="0.00" value={balance} onChange={event => setBalance(event.target.value)} required /></div><button className="button button-dark" disabled={busy}>Save update</button></div>
      </form>
      <details className="debt-history"><summary>Balance history ({debt.history.length})</summary><ul>{debt.history.map((entry, index) => <li key={index}><span>{new Date(entry.recordedAt).toLocaleString()}</span><strong>{money.format(entry.balanceCents / 100)}</strong></li>)}</ul></details>
      <details className="debt-history"><summary>Payoff comparison details {debt.aprBasisPoints === null ? '(not set)' : ''}</summary><form className="terms-form" onSubmit={event => { event.preventDefault(); onSaveTerms(debt.id, apr, minimum); }}><label htmlFor={`apr-${debt.id}`}>APR (%)</label><input id={`apr-${debt.id}`} type="number" min="0" max="1000" step="0.01" value={apr} onChange={event => setApr(event.target.value)} required /><label htmlFor={`minimum-${debt.id}`}>Minimum monthly payment ($)</label><input id={`minimum-${debt.id}`} type="number" min="0" max="1000000000" step="0.01" value={minimum} onChange={event => setMinimum(event.target.value)} required /><button className="button button-dark" disabled={busy}>Save details</button></form></details>
      <button className="plain-button delete-button" type="button" disabled={busy} onClick={() => { if (window.confirm(`Delete "${debt.name}" and its balance history?`)) onDelete(debt.id); }}>Delete debt</button>
    </article>
  );
}

export default function Account() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [mode, setMode] = useState('register');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [debts, setDebts] = useState(null);
  const [loadingDebts, setLoadingDebts] = useState(false);
  const [name, setName] = useState('');
  const [balance, setBalance] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [resetToken, setResetToken] = useState(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get('reset');
    if (token) window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#account`);
    return token || '';
  });

  useEffect(() => {
    function handleHashChange() {
      const token = new URLSearchParams(window.location.hash.slice(1)).get('reset');
      if (token) {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#account`);
        setError('');
        setNotice('');
        setResetToken(token);
      }
    }
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    if (resetToken) {
      setMode('reset');
      document.getElementById('account')?.scrollIntoView();
    }
  }, [resetToken]);

  useEffect(() => {
    request('/session')
      .then(setUser)
      .catch(error => { if (error.status !== 401) setError(`Could not check your account: ${error.message}`); })
      .finally(() => setChecking(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setDebts(null);
    setLoadingDebts(true);
    request('/debts')
      .then(data => { if (active) setDebts(data); })
      .catch(error => { if (active) setError(`Could not load your debts: ${error.message}`); })
      .finally(() => { if (active) setLoadingDebts(false); });
    return () => { active = false; };
  }, [user]);

  async function run(action) {
    setError('');
    setBusy(true);
    try {
      await action();
      return true;
    } catch (error) {
      if (error.status === 401 && error.message === 'Please sign in to continue.') {
        setUser(null);
        setDebts(null);
        setError('Your session has expired. Please sign in again.');
      } else {
        setError(error.message);
      }
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function authenticate(event) {
    event.preventDefault();
    await run(async () => {
      const account = await request(mode === 'register' ? '/register' : '/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      setPassword('');
      setUser(account);
    });
  }

  async function recover(event) {
    event.preventDefault();
    await run(async () => {
      const result = await request(mode === 'forgot' ? '/forgot-password' : '/reset-password', {
        method: 'POST',
        body: JSON.stringify(mode === 'forgot' ? { email } : { token: resetToken, password }),
      });
      setNotice(result.message);
      setPassword('');
      if (mode === 'reset') {
        setResetToken('');
        setUser(null);
        setDebts(null);
        setMode('login');
      }
    });
  }

  async function refreshDebts() {
    try {
      setDebts(await request('/debts'));
    } catch (error) {
      setDebts(null);
      throw new Error(`Your change was saved, but the list could not be refreshed: ${error.message} Reload the page to try again.`);
    }
  }

  async function addDebt(event) {
    event.preventDefault();
    await run(async () => {
      await request('/debts', { method: 'POST', body: JSON.stringify({ name, balance }) });
      setName('');
      setBalance('');
      await refreshDebts();
    });
  }

  function saveBalance(id, amount) {
    return run(async () => {
      await request(`/debts/${id}/balances`, { method: 'POST', body: JSON.stringify({ balance: amount }) });
      await refreshDebts();
    });
  }

  function saveTerms(id, apr, minimum) {
    return run(async () => {
      await request(`/debts/${id}/terms`, { method: 'PUT', body: JSON.stringify({ apr, minimum }) });
      await refreshDebts();
    });
  }

  function deleteDebt(id) {
    return run(async () => {
      await request(`/debts/${id}`, { method: 'DELETE' });
      await refreshDebts();
    });
  }

  async function signOut() {
    await run(async () => {
      await request('/logout', { method: 'POST' });
      setUser(null);
      setDebts(null);
      setDeletePassword('');
    });
  }

  async function deleteAccount(event) {
    event.preventDefault();
    if (!window.confirm('Permanently delete your account and all your debt history? This cannot be undone.')) return;
    await run(async () => {
      await request('/delete-account', { method: 'POST', body: JSON.stringify({ password: deletePassword }) });
      setUser(null);
      setDebts(null);
      setDeletePassword('');
    });
  }

  return (
    <section className="section account-section" id="account">
      <div className="container">
        <div className="section-heading"><div><div className="eyebrow muted-eyebrow"><span>✳</span> YOUR JOURNEY, YOUR PACE</div><h2>Make room for <em>progress.</em></h2></div><p>Keep track of your balances over time and see how far you’ve come.</p></div>
        {error && <div className="account-error" role="alert">{error}</div>}
        {notice && <div className="account-notice" role="status">{notice}</div>}
        {checking ? <p className="account-loading">Checking your account…</p> : (!user || mode === 'reset') ? (
          <div className="account-welcome">
            <div className="account-intro"><span className="account-icon"><LockKeyhole size={23} strokeWidth={1.5} /></span><h3>A place to see your progress.</h3><p>Create an account to save your debts, update balances, and look back at your progress whenever you need a little perspective.</p><p className="account-small">Your account information and balances are stored on this site’s server. Please don’t include account numbers in debt names. <a className="plain-button" href="#privacy">How your information is handled</a></p></div>
            <form className="account-form" onSubmit={mode === 'forgot' || mode === 'reset' ? recover : authenticate}>
              <h3>{mode === 'register' ? 'Create your account' : mode === 'login' ? 'Welcome back' : mode === 'forgot' ? 'Reset your password' : 'Choose a new password'}</h3>
              {mode !== 'reset' && <><label htmlFor="account-email">Email address</label><input id="account-email" type="email" autoComplete="email" maxLength="254" value={email} onChange={event => setEmail(event.target.value)} required /></>}
              {mode !== 'forgot' && <><label htmlFor="account-password">{mode === 'reset' ? 'New password' : 'Password'} <span>(12–128 characters)</span></label><input id="account-password" type="password" autoComplete={mode === 'register' || mode === 'reset' ? 'new-password' : 'current-password'} minLength="12" maxLength="128" value={password} onChange={event => setPassword(event.target.value)} required /></>}
              <button className="button button-dark" disabled={busy}>{mode === 'register' ? 'Create account' : mode === 'login' ? 'Sign in' : mode === 'forgot' ? 'Send recovery email' : 'Update password'} <ArrowRight size={16} /></button>
              {mode === 'login' && <p><button className="plain-button" type="button" onClick={() => { setMode('forgot'); setError(''); setNotice(''); }}>Forgot password?</button></p>}
              {mode !== 'reset' && <p>{mode === 'register' ? 'Already have an account?' : mode === 'login' ? 'New to Clearpath?' : 'Remembered your password?'} <button className="plain-button" type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setPassword(''); setError(''); setNotice(''); }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button></p>}
            </form>
          </div>
        ) : (
          <div className="account-dashboard">
            <div className="dashboard-top"><div><div className="eyebrow">YOUR DEBT DASHBOARD</div><h3>One step at a time.</h3><p>Signed in as {user.email}</p></div><button className="header-cta" type="button" onClick={signOut} disabled={busy}>Sign out</button></div>
            <Checklist request={request} />
            {debts ? <><div className="dashboard-summary"><span>COMBINED CURRENT BALANCE</span><strong>{money.format(debts.reduce((total, debt) => total + debt.history[0].balanceCents, 0) / 100)}</strong><small>{debts.length} {debts.length === 1 ? 'debt' : 'debts'} being tracked</small><ProgressSummary debts={debts} /></div>
            <PayoffComparison debts={debts} />
            <div className="dashboard-content"><div><div className="dashboard-label"><h3>Your debts</h3><span>Update a balance whenever it changes.</span></div>{debts.length ? <div className="debt-list">{debts.map(debt => <BalanceForm key={debt.id} debt={debt} onSave={saveBalance} onSaveTerms={saveTerms} onDelete={deleteDebt} busy={busy} />)}</div> : <p className="empty-debts">Nothing here yet. Add your first debt to get started.</p>}</div>
              <form className="add-debt-form" onSubmit={addDebt}><span className="account-icon"><Plus size={22} /></span><h3>Add a debt</h3><p>Use a name you’ll recognize, like “Credit card.”</p><label htmlFor="debt-name">Debt name</label><input id="debt-name" maxLength="80" value={name} onChange={event => setName(event.target.value)} required /><label htmlFor="debt-balance">Starting balance ($)</label><input id="debt-balance" type="number" min="0.01" max="1000000000" step="0.01" inputMode="decimal" value={balance} onChange={event => setBalance(event.target.value)} required /><button className="button button-dark" disabled={busy}>Add debt <ArrowRight size={16} /></button></form>
            </div></> : <p className="account-loading">{loadingDebts ? 'Loading your debts…' : 'Your debts are unavailable. Reload the page to try again.'}</p>}
            <details className="delete-account"><summary>Delete account</summary><p>Permanently delete your account and all saved debts and balance history.</p><form onSubmit={deleteAccount}><label htmlFor="delete-password">Confirm your password</label><input id="delete-password" type="password" autoComplete="current-password" minLength="12" maxLength="128" value={deletePassword} onChange={event => setDeletePassword(event.target.value)} required /><button className="plain-button delete-button" disabled={busy}>Delete my account</button></form></details>
          </div>
        )}
      </div>
    </section>
  );
}
