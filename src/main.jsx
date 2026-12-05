import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowDown,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Calculator,
  Check,
  CircleHelp,
  Compass,
  HeartHandshake,
  Leaf,
  Menu,
  MessageCircle,
  Sparkles,
  X,
} from 'lucide-react';
import { calculatePayoff } from './payoff.js';
import Account from './Account.jsx';
import PwaStatus from './PwaStatus.jsx';
import './styles.css';

const topics = [
  {
    number: '01',
    category: 'THE BASICS',
    title: 'Understand your debt',
    description: 'Get clear on what you owe, who you owe, and where to begin.',
    icon: BookOpen,
    tone: 'lavender',
    link: 'https://www.consumerfinance.gov/consumer-tools/educator-tools/your-money-your-goals/toolkit/#dealing-with-debt',
    linkLabel: 'Explore debt basics',
  },
  {
    number: '02',
    category: 'YOUR OPTIONS',
    title: 'Explore ways to pay it off',
    description: 'Learn about different approaches and find what fits your life.',
    icon: Compass,
    tone: 'peach',
    link: 'https://files.consumerfinance.gov/f/documents/cfpb_your-money-your-goals_debt-action-plan_tool_2018-11.pdf',
    linkLabel: 'Understand your options',
  },
  {
    number: '03',
    category: 'EXTRA SUPPORT',
    title: 'Know when to ask for help',
    description: 'Understand your options for getting trustworthy guidance.',
    icon: HeartHandshake,
    tone: 'green',
    link: 'https://www.consumerfinance.gov/ask-cfpb/what-is-credit-counseling-en-1451/',
    linkLabel: 'Find the right support',
  },
];

const resources = [
  {
    category: 'Getting started',
    time: 'TOOLKIT',
    title: 'Get a clearer picture of what you owe',
    description: 'Find tools to list your debts and start making sense of them.',
    link: 'https://www.consumerfinance.gov/consumer-tools/educator-tools/your-money-your-goals/toolkit/#dealing-with-debt',
    color: 'purple',
    icon: Sparkles,
    source: 'Consumer Financial Protection Bureau',
  },
  {
    category: 'Payoff strategies',
    time: 'WORKSHEET',
    title: 'How to make a plan to pay down your debt',
    description: 'Compare approaches and make a plan that works for you.',
    link: 'https://files.consumerfinance.gov/f/documents/cfpb_your-money-your-goals_debt-action-plan_tool_2018-11.pdf',
    color: 'yellow',
    icon: Compass,
    source: 'Consumer Financial Protection Bureau',
  },
  {
    category: 'Getting help',
    time: 'GUIDE',
    title: 'What to know about credit counseling',
    description: 'Learn what a credit counselor does and how to find one.',
    link: 'https://www.consumerfinance.gov/ask-cfpb/what-is-credit-counseling-en-1451/',
    color: 'pink',
    icon: MessageCircle,
    source: 'Consumer Financial Protection Bureau',
  },
];

const filters = ['All topics', 'Getting started', 'Payoff strategies', 'Getting help'];

function Logo() {
  return (
    <a className="logo" href="#top" aria-label="Clearpath home">
      <span className="logo-mark"><Leaf size={17} strokeWidth={2.2} /></span>
      clearpath<span className="logo-dot">.</span>
    </a>
  );
}

function HeroIllustration() {
  return (
    <div className="hero-art" aria-hidden="true">
      <div className="art-orbit orbit-one" />
      <div className="art-orbit orbit-two" />
      <span className="art-sparkle sparkle-one">✳</span>
      <span className="art-sparkle sparkle-two">✦</span>
      <span className="art-sparkle sparkle-three">✧</span>
      <div className="art-card">
        <div className="art-card-top"><span className="mini-logo"><Leaf size={12} /></span><span>YOUR WAY FORWARD</span><span>•••</span></div>
        <div className="art-title">One step at a time<span>.</span></div>
        <div className="art-subtitle">A little progress is still progress.</div>
        <div className="art-chart">
          <div className="chart-line line-one" />
          <div className="chart-line line-two" />
          <div className="chart-line line-three" />
          <svg viewBox="0 0 300 130" preserveAspectRatio="none">
            <path d="M0 106 C32 101 40 95 64 98 S102 84 127 79 S157 82 179 60 S219 50 237 42 S272 29 300 15 L300 130 L0 130Z" fill="#e1eadc" />
            <path d="M0 106 C32 101 40 95 64 98 S102 84 127 79 S157 82 179 60 S219 50 237 42 S272 29 300 15" fill="none" stroke="#799576" strokeWidth="3" strokeLinecap="round" />
          </svg>
          <span className="chart-dot" />
        </div>
        <div className="art-bottom"><span>YOUR JOURNEY</span><span>LOOKING AHEAD <ArrowRight size={11} /></span></div>
      </div>
      <div className="art-note"><span className="art-note-icon"><Check size={16} /></span><span><strong>Small steps add up</strong><small>You've got this.</small></span></div>
      <div className="art-flower"><span>✿</span></div>
    </div>
  );
}

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

function PayoffCalculator() {
  const [values, setValues] = useState({ balance: '', apr: '', payment: '' });
  const [result, setResult] = useState(null);

  function updateValue(event) {
    setValues({ ...values, [event.target.name]: event.target.value });
    setResult(null);
  }

  function handleSubmit(event) {
    event.preventDefault();
    setResult(calculatePayoff(Number(values.balance), Number(values.apr), Number(values.payment)));
  }

  const years = result?.months ? Math.floor(result.months / 12) : 0;
  const remainingMonths = result?.months ? result.months % 12 : 0;
  const duration = [
    years ? `${years} ${years === 1 ? 'year' : 'years'}` : '',
    remainingMonths ? `${remainingMonths} ${remainingMonths === 1 ? 'month' : 'months'}` : '',
  ].filter(Boolean).join(' and ');

  return (
    <section className="section calculator-section" id="calculator">
      <div className="container">
        <div className="section-heading calculator-heading">
          <div><div className="eyebrow muted-eyebrow"><span>✳</span> YOUR NEXT STEP, IN NUMBERS</div><h2>See what’s <em>possible.</em></h2></div>
          <p>Get a clearer picture of how your monthly payment could move you toward paying off a debt.</p>
        </div>
        <div className="calculator-layout">
          <form className="calculator-form" onSubmit={handleSubmit}>
            <div className="calculator-form-heading"><span className="calculator-icon"><Calculator size={23} strokeWidth={1.5} /></span><div><h3>Debt payoff calculator</h3><p>Start with one debt at a time.</p></div></div>
            <div className="calculator-fields">
              <label htmlFor="balance">Current balance <span>How much do you owe?</span></label>
              <div className="input-wrap"><span aria-hidden="true">$</span><input id="balance" name="balance" type="number" inputMode="decimal" min="0.01" max="1000000000" step="0.01" placeholder="e.g. 5,000" value={values.balance} onChange={updateValue} required /></div>
              <label htmlFor="apr">Interest rate (APR) <span>Your annual interest rate.</span></label>
              <div className="input-wrap"><input id="apr" name="apr" type="number" inputMode="decimal" min="0" max="1000" step="0.01" placeholder="e.g. 18" value={values.apr} onChange={updateValue} required /><span aria-hidden="true">%</span></div>
              <label htmlFor="payment">Monthly payment <span>How much can you pay each month?</span></label>
              <div className="input-wrap"><span aria-hidden="true">$</span><input id="payment" name="payment" type="number" inputMode="decimal" min="0.01" max="1000000000" step="0.01" placeholder="e.g. 200" value={values.payment} onChange={updateValue} required /></div>
            </div>
            <button className="button button-dark calculator-submit" type="submit">Calculate my payoff <ArrowRight size={17} /></button>
            <p className="calculator-privacy">Your numbers stay in your browser.</p>
          </form>
          <div className="calculator-result" aria-live="polite">
            {result?.error ? (
              <div className="result-message" role="alert"><span className="result-spark">✳</span><h3>Let’s try a different amount.</h3><p>{result.error} Try a higher monthly payment or explore your options for support.</p><a className="text-link" href="#support">Explore support <ArrowRight size={15} /></a></div>
            ) : result ? (
              <div className="result-content">
                <div className="eyebrow">YOUR ESTIMATED PAYOFF</div>
                <p className="result-intro">At this pace, you could pay off this debt in</p>
                <div className="result-duration">{duration}<span>.</span></div>
                <p className="result-subtext">{result.months} {result.months === 1 ? 'monthly payment' : 'monthly payments'}, including a final payment that may be smaller.</p>
                <div className="result-totals"><div><span>Estimated interest</span><strong>{money.format(result.totalInterest)}</strong></div><div><span>Estimated total paid</span><strong>{money.format(result.totalPaid)}</strong></div></div>
                <p className="result-note">A little progress is still progress. You can adjust your numbers and try again.</p>
              </div>
            ) : (
              <div className="result-message"><span className="result-spark">✳</span><h3>A clearer picture starts here.</h3><p>Enter your numbers to see an estimated payoff timeline and how much interest you could pay.</p><div className="result-decor"><span /><span /><span /><span /></div></div>
            )}
          </div>
        </div>
        <p className="calculator-disclaimer">This estimate assumes a fixed APR, interest calculated monthly, and the same payment each month, with no new charges or fees. Actual results may differ based on your lender’s terms, daily interest, and payment timing. This is educational information, not financial advice.</p>
      </div>
    </section>
  );
}

function App() {
  const [activeFilter, setActiveFilter] = useState('All topics');
  const [menuOpen, setMenuOpen] = useState(false);
  const shownResources = activeFilter === 'All topics'
    ? resources
    : resources.filter((resource) => resource.category === activeFilter);

  return (
    <>
      <header className="site-header" id="top">
        <div className="header-inner">
          <Logo />
          <nav className={menuOpen ? 'main-nav is-open' : 'main-nav'} aria-label="Main navigation">
            <a href="#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a>
            <a href="#explore" onClick={() => setMenuOpen(false)}>Explore topics</a>
            <a href="#calculator" onClick={() => setMenuOpen(false)}>Calculator</a>
            <a href="#account" onClick={() => setMenuOpen(false)}>My progress</a>
            <a href="#resources" onClick={() => setMenuOpen(false)}>Resources</a>
            <a href="#support" onClick={() => setMenuOpen(false)}>About us</a>
          </nav>
          <a className="header-cta" href="#explore">Let’s get started <ArrowUpRight size={15} /></a>
          <button className="menu-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen} aria-label={menuOpen ? 'Close menu' : 'Open menu'}>
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </header>

      <PwaStatus />

      <main>
        <section className="hero">
          <div className="container hero-grid">
            <div className="hero-copy">
              <div className="eyebrow"><span className="eyebrow-spark">✳</span> A LITTLE CLARITY GOES A LONG WAY</div>
              <h1>Debt is hard.<br /><em>Finding your way<br className="desktop-break" /> forward</em> doesn’t<br className="desktop-break" /> have to be.</h1>
              <p>Take a breath. You’re in the right place. We’re here to help you understand your options and take the next step, at your own pace.</p>
              <div className="hero-actions">
                <a className="button button-dark" href="#explore">Find your starting point <ArrowRight size={17} /></a>
                <a className="text-link" href="#how-it-works">See how it works <ArrowDown size={15} /></a>
              </div>
              <div className="hero-reassurance"><span className="reassurance-icon"><Check size={13} /></span> No judgment. Just a clearer path forward.</div>
            </div>
            <HeroIllustration />
          </div>
          <div className="hero-bottom container"><span>HERE FOR THE NEXT CHAPTER</span><span className="hero-bottom-right">A BETTER WAY FORWARD <ArrowDownRight size={14} /></span></div>
        </section>

        <section className="intro-strip" id="how-it-works">
          <div className="container intro-inner">
            <div className="intro-icon"><HeartHandshake size={23} strokeWidth={1.5} /></div>
            <p><strong>First things first: you’re not alone.</strong><span> Wherever you are in your journey, we’ll help you make sense of what comes next.</span></p>
            <a href="#support">A note from us <ArrowRight size={15} /></a>
          </div>
        </section>

        <section className="section topics-section" id="explore">
          <div className="container">
            <div className="section-heading">
              <div><div className="eyebrow muted-eyebrow"><span>✳</span> START WHERE YOU ARE</div><h2>A little guidance can<br /><em>go a long way.</em></h2></div>
              <p>There’s no one-size-fits-all way forward. Explore the topics that feel right for you today.</p>
            </div>
            <div className="topic-grid">
              {topics.map(({ number, category, title, description, icon: Icon, tone, link, linkLabel }) => (
                <a className={`topic-card ${tone}`} key={number} href={link} target="_blank" rel="noreferrer">
                  <div className="topic-top"><span className="topic-icon"><Icon size={25} strokeWidth={1.5} /></span><span className="topic-number">{number} / 03</span></div>
                  <div className="topic-category">{category}</div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                  <div className="topic-link">{linkLabel} <span><ArrowUpRight size={17} /></span></div>
                </a>
              ))}
            </div>
          </div>
        </section>

        <PayoffCalculator />

        <Account />

        <section className="section urgent-section" id="urgent-help">
          <div className="container">
            <div className="section-heading"><div><div className="eyebrow muted-eyebrow"><span>✳</span> WHEN SOMETHING FEELS URGENT</div><h2>You have <em>options.</em></h2></div><p>You don’t have to figure it out alone. Start with the situation that sounds closest to yours.</p></div>
            <div className="urgent-grid">
              <article><span>01</span><h3>Can’t make a payment?</h3><p>Contact your creditor as soon as you can. Explain what you can afford and ask about available hardship options. You don’t have to be behind to ask.</p><a href="https://www.consumerfinance.gov/ask-cfpb/what-should-i-do-if-i-cant-pay-my-credit-card-bills-en-1697/" target="_blank" rel="noreferrer">What to ask your card company <ArrowUpRight size={15} /></a></article>
              <article><span>02</span><h3>A collector contacted you?</h3><p>Ask for information about the debt and verify the collector before sharing sensitive information. Keep copies of communications and note any deadlines.</p><a href="https://www.consumerfinance.gov/ask-cfpb/what-should-i-do-when-a-debt-collector-contacts-me-en-1695/" target="_blank" rel="noreferrer">Understand your rights <ArrowUpRight size={15} /></a></article>
              <article><span>03</span><h3>Received court papers?</h3><p>Read the papers carefully and respond by the deadline. Consider contacting a lawyer or legal aid; responding does not mean you agree you owe the debt.</p><a href="https://www.consumerfinance.gov/ask-cfpb/what-should-i-do-if-im-sued-by-a-debt-collector-or-creditor-en-334/" target="_blank" rel="noreferrer">Learn what to do next <ArrowUpRight size={15} /></a></article>
              <article><span>04</span><h3>Need someone to talk to?</h3><p>A nonprofit credit counselor can help you review your budget and options. Ask about fees and services before you agree to a plan.</p><a href="https://www.consumerfinance.gov/ask-cfpb/what-is-credit-counseling-en-1451/" target="_blank" rel="noreferrer">Find credit counseling guidance <ArrowUpRight size={15} /></a></article>
            </div>
            <p className="urgent-note">Information from the Consumer Financial Protection Bureau. This is general education, not legal or financial advice.</p>
          </div>
        </section>

        <section className="section resources-section" id="resources">
          <div className="container">
            <div className="section-heading resources-heading">
              <div><div className="eyebrow muted-eyebrow"><span>✳</span> KNOWLEDGE IS A GOOD PLACE TO START</div><h2>Helpful reads, <em>real clarity.</em></h2></div>
              <p>Plain-language resources to help you feel a little more confident about your next move.</p>
            </div>
            <div className="filters" aria-label="Filter resources">
              {filters.map((filter) => <button key={filter} className={filter === activeFilter ? 'filter active' : 'filter'} aria-pressed={filter === activeFilter} onClick={() => setActiveFilter(filter)}>{filter}</button>)}
            </div>
            <div className="resource-grid">
              {shownResources.map(({ category, time, title, description, link, color, icon: Icon, source }) => (
                <a className="resource-card" href={link} target="_blank" rel="noreferrer" key={title}>
                  <div className={`resource-image ${color}`}>
                    <span className="resource-image-orbit" />
                    <span className="resource-image-icon"><Icon size={31} strokeWidth={1.4} /></span>
                    <span className="resource-image-spark">✳</span>
                    <span className="resource-image-label">A LITTLE MORE CLARITY</span>
                  </div>
                  <div className="resource-meta"><span>{category}</span><span>{time}</span></div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                  <div className="resource-source">{source} <ArrowUpRight size={15} /></div>
                </a>
              ))}
            </div>
          </div>
        </section>

        <section className="support-section" id="support">
          <div className="container support-inner">
            <div className="support-copy">
              <div className="eyebrow"><span>✳</span> A NOTE FROM CLEARPATH</div>
              <h2>It’s okay to not have<br /><em>it all figured out.</em></h2>
              <p>Money can be complicated. Getting support shouldn’t be. Clearpath is a starting place for honest information, useful resources, and a little more breathing room.</p>
              <a className="button button-light" href="https://www.consumerfinance.gov/ask-cfpb/what-is-credit-counseling-en-1451/" target="_blank" rel="noreferrer">Explore trusted support <ArrowUpRight size={17} /></a>
            </div>
            <div className="support-quote"><span className="quote-star">✳</span><blockquote>“You don’t have to see the whole path to take the next step.”</blockquote><div className="quote-line" /><span>ONE STEP AT A TIME</span></div>
          </div>
        </section>

        <section className="help-bar">
          <div className="container help-inner"><div className="help-icon"><CircleHelp size={22} /></div><div><strong>Not sure where to start?</strong><p>That’s okay. Start with the basics and go from there.</p></div><a href="#explore">Explore your options <ArrowRight size={16} /></a></div>
        </section>
        <section className="privacy-section" id="privacy"><div className="container"><h2>About your information</h2><p>Account emails, debt details, balance history, and checklist entries are stored on the site operator’s server; balances are not encrypted in the database. A session cookie keeps you signed in. Passwords are stored as salted hashes, not plaintext. The app caches its public files for offline use, but not account or debt data. If configured, the email provider receives your email address to deliver recovery messages. This site also loads fonts from Google.</p><p>You can delete your debts or account in your dashboard. Backups may retain copies; ask the site operator about their retention policy. Don’t include account numbers or other sensitive identifiers in debt names or actions.</p></div></section>
      </main>
      <footer>
        <div className="container footer-inner"><div><Logo /><p>A little clarity for the road ahead.</p></div><div className="footer-links"><a href="#explore">Explore topics</a><a href="#calculator">Calculator</a><a href="#account">My progress</a><a href="#urgent-help">Urgent help</a><a href="#privacy">Privacy</a><a href="#resources">Resources</a><a href="#support">About us</a></div></div>
        <div className="container footer-bottom"><span>© {new Date().getFullYear()} Clearpath. Made for moving forward.</span><span>Educational information only; not financial or legal advice.</span></div>
      </footer>
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
