"use client";
import { useEffect, useState, useRef } from 'react';
import { Zap, FlaskConical, ArrowDown, ArrowUp, RotateCcw, BookOpen, Download, Wallet, FileText, ExternalLink } from 'lucide-react';
import { PracticeChart } from '@/components/practice-chart';
import { freshPractice, applyPractice, account, margin, pnlAt, liquidationPrice, type Command, type Trader, type Direction, type Practice } from '@/lib/derivatives';
import './practice.css';

const KEY = 'lazer-derivatives-practice-v1';
const TRADER_KEY = `${KEY}-trader`;
const number = (v: number) => (v === 0 ? 0 : v).toLocaleString('en-US');
const signed = (v: number) => `${v >= 0 ? '+' : ''}${number(v)}`;
type Tab = 'Positions' | 'Orders' | 'Journal';
type Panel = 'Trade' | 'Funding' | 'Guide';
// Allow indentation in older files, but apply the same compact byte limit in both directions.
const MAX_FILE_BYTES = 1_000_000;
const MAX_COMPACT_BYTES = 500_000;
const jsonBlob = (json: string) => new Blob([json], { type: 'application/json' });
const historyJSON = (commands: Command[]) => JSON.stringify({ version: 1, commands });
function checkSize(json: string) {
  if (jsonBlob(json).size > MAX_COMPACT_BYTES) throw Error('Journal exceeds 500,000 bytes of compact JSON. Your session is unchanged.');
}
function readSaved() {
  try { return sessionStorage.getItem(KEY); }
  catch { throw Error('Browser storage is unavailable. Allow session storage and reload before changing the journal.'); }
}
function replay(value: unknown): { commands: Command[]; state: Practice } {
  if (!value || typeof value !== 'object' || !('version' in value) || value.version !== 1 || !('commands' in value) || !Array.isArray(value.commands) || value.commands.length > 1_000) throw Error('Invalid Lazer practice journal.');
  let state = freshPractice(); for (const command of value.commands) state = applyPractice(state, command);
  return { commands: value.commands, state };
}
export default function Home() {
  const [state, setState] = useState(freshPractice), [commands, setCommands] = useState<Command[]>([]);
  const backupInput = useRef<HTMLInputElement>(null);
  const [lock, setLock] = useState<'loading' | 'unavailable' | 'unreadable' | 'oversized' | null>('loading');
  const ready = lock === null;
  const snapshot = useRef<{ commands: Command[]; saved: string | null } | null>(null);
  const importId = useRef(0);
  const [showSample, setShowSample] = useState(false);
  const [sampleCommands, setSampleCommands] = useState<Command[] | null>(null);
  const [trader, setTrader] = useState<Trader>('Alice'), [side, setSide] = useState<Direction>('long');
  const [price, setPrice] = useState('60000'), [quantity, setQuantity] = useState('100'), [leverage, setLeverage] = useState(2);
  const [tab, setTab] = useState<Tab>('Positions'), [panel, setPanel] = useState<Panel>('Trade'), [error, setError] = useState(''), [message, setMessage] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      let saved: string | null;
      try { saved = readSaved(); }
      catch (e) {
        setLock('unavailable');
        setError((e as Error).message);
        return;
      }
      try {
        const restored = saved === null ? { state: freshPractice(), commands: [] } : replay(JSON.parse(saved));
        snapshot.current = { saved, commands: restored.commands };
        setState(restored.state); setCommands(restored.commands);
        if (jsonBlob(historyJSON(restored.commands)).size > MAX_COMPACT_BYTES) {
          setLock('oversized');
          setError('Saved commands exceed 500,000 bytes. This journal is read-only. Open Journal to download the original for recovery.');
          return;
        }
        setLock(null);
        if (saved === null) setShowSample(true);
        else setMessage(`Restored ${restored.commands.length} practice commands.`);
      } catch {
        const empty: Command[] = [];
        snapshot.current = { saved, commands: empty };
        setCommands(empty);
        setLock('unreadable');
        setError('The saved practice journal could not be restored. Changes are blocked. Open Journal to confirm discard only if you no longer need it.');
        return;
      }
      try { if (sessionStorage.getItem(TRADER_KEY) === 'Bob') setTrader('Bob'); }
      catch { setError('Browser storage is unavailable. Your trader selection could not be restored.'); }
    }, 0);
    return () => {
      clearTimeout(timer);
      snapshot.current = null;
    };
  }, []);
  function selectTrader(next: Trader) {
    setTrader(next);
    try { sessionStorage.setItem(TRADER_KEY, next); }
    catch { setError('Browser storage is unavailable. Your trader selection may change on reload.'); }
  }
  // Compare both the render's command identity and the exact bytes read from storage.
  // A late file read must not replace a newer session, even after an identical replay.
  function checkCurrent() {
    const current = snapshot.current;
    if (!current || current.commands !== commands || readSaved() !== current.saved) {
      throw Error('The saved journal changed. Reload and check it before continuing.');
    }
  }
  function persist(next: Practice, history: Command[], discard = false) {
    if (!ready && !(discard && !history.length && lock === 'unreadable')) throw Error('This journal is read-only.');
    const saved = historyJSON(history);
    checkSize(saved);
    checkCurrent();
    try { sessionStorage.setItem(KEY, saved); }
    catch { throw Error('Browser storage is unavailable. Your balances are unchanged. Allow session storage or free space, then retry.'); }
    snapshot.current = { saved, commands: history };
    setLock(null); setShowSample(false); setSampleCommands(null);
    setState(next); setCommands(history);
  }
  function act(command: Command) {
    try {
      if (!ready) return;
      if (commands.length >= 1_000) throw Error('Export this journal and start a new practice session.');
      const next = applyPractice(state, command); persist(next, [...commands, command]);
      setError(''); setMessage(next.events.at(-1)?.message || 'Practice order processed.');
    } catch (e) { setError((e as Error).message); }
  }
  function openJournal() {
    setPanel('Trade');
    setTab('Journal');
    requestAnimationFrame(() => {
      document.getElementById('journal-tab')?.focus({ preventScroll: true });
      document.getElementById('practice-ledger')?.scrollIntoView({ block: 'start' });
    });
  }
  function runSample(kind: 'full' | 'partial' = 'full') {
    if (!ready || !showSample || commands.length) return;
    try {
      const limit = { price: 60_000, quantity: 100, leverage: 2 };
      const orders: Command[] = [
        { action: 'place', trader: 'Alice', side: 'long', ...limit },
        { action: 'place', trader: 'Bob', side: 'short', ...limit, quantity: kind === 'partial' ? 40 : 100 },
        ...(kind === 'partial' ? [{ action: 'mark' as const, price: 63_000 }] : []),
      ];
      // Save once so a failed match or storage write cannot leave a partial sample.
      const matched = orders.reduce(applyPractice, state);
      persist(matched, orders);
      setSampleCommands(orders);
      setError('');
      setMessage(kind === 'partial' ? 'Sample complete: 40 matched, 60 remain open, then fictional price rises 5%. Explore Orders and Positions.' : matched.events.at(-1)!.message);
      setTab('Journal');
      requestAnimationFrame(() => document.querySelector<HTMLLIElement>('.lz-journal li')?.focus());
    } catch (e) { setError((e as Error).message); }
  }
  function resetGuidedSample() {
    if (!ready || sampleCommands === null || sampleCommands !== commands) return;
    try {
      checkCurrent();
      if (!window.confirm('Reset only the fictional guided sample in this tab? Your own journals, shared rooms and wallets are not affected.')) return;
      persist(freshPractice(), []);
      setShowSample(true);
      setTab('Positions');
      setMessage('Fictional guided sample reset. Choose either example again.');
      setError('');
    } catch (e) { setError((e as Error).message); }
  }
  function journalBackup() {
    const full = jsonBlob(JSON.stringify({ version: 1, mode: 'practice', commands, result: state }));
    // Persistence bounds the complete commands-only form, including extra fields.
    return full.size <= MAX_COMPACT_BYTES
      ? { blob: full, commandsOnly: false }
      : { blob: jsonBlob(historyJSON(commands)), commandsOnly: true };
  }
  function exportJournal() {
    if (!ready && lock !== 'oversized') return;
    try {
      const recovery = lock === 'oversized';
      const original = snapshot.current?.saved;
      const { blob, commandsOnly } = recovery && original
        ? { blob: jsonBlob(original), commandsOnly: false }
        : journalBackup();
      const url = URL.createObjectURL(blob);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      const a = document.createElement('a'); a.href = url;
      a.download = recovery ? 'lazer-journal-recovery.json' : 'lazer-practice-journal.json';
      a.click();
      setError('');
      if (recovery) {
        setMessage('Recovery download requested. Keep the original file. It exceeds the replay limit.');
        return;
      }
      const note = commandsOnly ? ' Results exceeded the size limit. The backup contains all commands and replay recalculates results.' : '';
      setMessage('Download requested.' + note + ' Check your downloads before restarting. Your journal is unchanged.');
    } catch (e) { setError((e as Error).message); }
  }
  async function importJournal(file?: File) {
    if (!ready || !file) return;
    const id = ++importId.current;
    try {
      if (file.size > MAX_FILE_BYTES) throw Error('Journal file exceeds 1,000,000 bytes.');
      const text = await file.text();
      if (id !== importId.current) return;
      checkCurrent();
      const value: unknown = JSON.parse(text);
      checkSize(JSON.stringify(value));
      const restored = replay(value);
      if (commands.length && historyJSON(commands) !== historyJSON(restored.commands) &&
          !window.confirm('Replace the current practice journal with the imported commands? Export first to keep your current session.')) return;
      persist(restored.state, restored.commands);
      setMessage(`Replayed ${restored.commands.length} commands. All balances were recalculated.`); setError('');
    } catch (e) { if (id === importId.current) setError((e as Error).message); }
  }
  async function restart(file?: File) {
    try {
      if (lock === 'unreadable') {
        if (file) return;
        checkCurrent();
        if (!window.confirm('Discard the unreadable saved journal and restart? This cannot be undone.')) return;
      } else {
        if (!ready || !file || !commands.length) return;
        const { blob: expected } = journalBackup();
        const mismatch = 'Backup does not match this journal. Export the current journal and select that file.';
        if (file.size !== expected.size) throw Error(mismatch);
        const bytes = new Uint8Array(await file.arrayBuffer());
        const original = new Uint8Array(await expected.arrayBuffer());
        if (bytes.length !== original.length || !bytes.every((byte, i) => byte === original[i])) throw Error(mismatch);
        if (snapshot.current?.commands !== commands) throw Error(mismatch);
        checkCurrent();
        if (!window.confirm('Backup verified. Clear all ' + commands.length + ' practice commands and restart?')) return;
      }
      persist(freshPractice(), [], lock === 'unreadable');
      setMessage('A fresh practice session is ready.'); setError('');
    } catch (e) { setError((e as Error).message); }
  }
  const balance = account(state, trader), open = state.positions.filter(p => p.status === 'open');
  let required: number | null = null; try { required = margin(Number(quantity), Number(price), leverage); } catch {}
  const book = [...state.orders].sort((a, b) => b.price - a.price || a.id - b.id);
  return <main className="lz">
    <header className="lz-header"><a href="/" className="lz-brand"><Zap size={30} fill="currentColor" />LAZER</a>
      <nav aria-label="Main navigation">{(['Trade', 'Funding'] as const).map(p => <button key={p} onClick={() => setPanel(p)} className={panel === p ? 'selected' : ''}>{p}</button>)}<button onClick={openJournal}>Journal</button><button className={panel === 'Guide' ? 'selected' : ''} onClick={() => setPanel('Guide')}>Guide</button></nav>
      <a className="lz-mode" href="/market">Shared test rooms →</a><label className="lz-trader"><span>Trader</span><select aria-label="Active trader" disabled={!ready} value={trader} onChange={e => selectTrader(e.target.value as Trader)}><option>Alice</option><option>Bob</option></select></label>
    </header>
    <div className="lz-disclosure"><FlaskConical size={20} /><p><strong>Practice sats only.</strong> No real deposits. Alice and Bob trade inside this browser tab. No external liquidity.</p></div>
    {error && <div role="alert" className="lz-error">{error}<button onClick={() => setError('')}>Dismiss</button></div>}
    <div className="lz-market"><h1><span>₿</span> BTC/USD <small>Inverse</small></h1><div><span>Scenario price</span><strong>${number(state.price)}.00</strong></div><div><span>Margin</span><strong>Isolated · 1–5×</strong></div><div><span>Settlement</span><strong>Practice SATS</strong></div><p>Lazer’s independent<br />derivatives test environment.</p></div>
    {panel === 'Trade' ? <>
      {showSample && <section className="lz-panel lz-sample" aria-labelledby="sample-heading">
        <div>
          <h2 id="sample-heading">Try a two-trader fill</h2>
          <p><strong className="long">Alice</strong> places a long for 100 contracts at $60,000.
            {' '}<strong className="short">Bob</strong> matches it with a short. Both use 2× leverage.</p>
        </div>
        <div><button type="button" onClick={() => runSample()}>Run sample &amp; open Journal</button>
        <button type="button" onClick={() => runSample('partial')}>Try partial fill and +5% price step</button>
        <p>Partial example: Bob takes 40 of Alice’s 100 contracts; 60 remain in the book. A fictitious price step shows the result without real funds.</p></div>
      </section>}
      {ready && sampleCommands === commands && <section className="lz-panel lz-sample" aria-labelledby="reset-sample-heading">
        <div><h2 id="reset-sample-heading">Fictional guided sample</h2><p>Restart this untouched sample without downloading anything. Custom or restored journals still require a verified backup.</p></div>
        <button type="button" onClick={resetGuidedSample}>Reset guided sample</button>
      </section>}
      <section className="lz-grid">
        <section className="lz-panel lz-scenario"><div className="lz-title"><h2>BTC/USD <span>· Scenario</span></h2><span>{state.prices.length - 1} price step{state.prices.length === 2 ? '' : 's'}</span></div><p className="lz-caption">Your scenario history. Not live market data.</p><PracticeChart prices={state.prices} />
          <div className="lz-scenario-controls"><h3>Scenario controls</h3><p>Move the price to test P&amp;L and liquidation.</p><div><button disabled={!ready} onClick={() => act({ action: 'mark', price: Math.max(1000, Math.round(state.price * .95)) })}><ArrowDown size={17} /><span>Price −5%<small>${number(Math.max(1000, Math.round(state.price * .95)))}</small></span></button><button disabled={!ready} onClick={() => act({ action: 'mark', price: 60_000 })}><RotateCcw size={16} /><span>Reset price<small>$60,000</small></span></button><button disabled={!ready} onClick={() => act({ action: 'mark', price: Math.min(1_000_000, Math.round(state.price * 1.05)) })}><ArrowUp size={17} /><span>Price +5%<small>${number(Math.min(1_000_000, Math.round(state.price * 1.05)))}</small></span></button></div></div>
        </section>
        <section className="lz-panel lz-book"><h2>Order book <small>(BTC/USD)</small></h2><div className="lz-book-head"><span>Price USD</span><span>Contracts</span><span>Trader</span></div>
          {book.length ? book.map(o => <button className={`lz-book-row ${o.side}`} key={o.id} title="Use this limit price" onClick={() => setPrice(String(o.price))}><span>{number(o.price)}</span><span>{o.remaining}</span><span>{o.trader}</span></button>) : <div className="lz-empty"><BookOpen size={30} /><h3>No resting orders</h3><p>Place an order, then switch traders to take the other side.</p></div>}
          <div className="lz-book-mark">{number(state.price)}<small>Scenario price</small></div><p className="lz-caption">Price priority, then time priority.<br />Orders from the same trader do not match.</p>
        </section>
        <section className="lz-panel lz-ticket"><h2>Place order</h2><div className="lz-side" role="group" aria-label="Position direction"><button aria-pressed={side === 'long'} className={side === 'long' ? 'active-long' : ''} onClick={() => setSide('long')}>Long</button><button aria-pressed={side === 'short'} className={side === 'short' ? 'active-short' : ''} onClick={() => setSide('short')}>Short</button></div>
          <p className="lz-ticket-note">{trader} · Limit order<br />1 contract = $1 of BTC/USD exposure.</p>
          <form onSubmit={e => { e.preventDefault(); act({ action: 'place', trader, side, price: Number(price), quantity: Number(quantity), leverage }); }}>
            <label>Limit price (USD)<input type="number" min="1000" max="1000000" step="1" required value={price} onChange={e => setPrice(e.target.value)} /></label>
            <label>Contracts (USD)<input type="number" min="1" max="10000" step="1" required value={quantity} onChange={e => setQuantity(e.target.value)} /></label>
            <label className="lz-leverage">Leverage <strong>{leverage}×</strong><input aria-label="Leverage" type="range" min="1" max="5" step="1" value={leverage} onChange={e => setLeverage(Number(e.target.value))} /><span>1×</span><span>5×</span></label>
            <div className="lz-margin"><span>Margin at limit</span><strong>{required === null ? '—' : number(required)} sats</strong></div>
            <strong className="lz-status">Practice Only · Simulated orders in this tab</strong>
            <button disabled={!ready || required === null || required > balance.available} className={`lz-submit ${side}`}>Place practice {side}</button>
          </form><p className="lz-caption">No match, no position. Execution uses the resting order’s price; required sats may change.</p>
        </section>
      </section>
      <section id="practice-ledger" className="lz-panel lz-ledger"><div className="lz-tabs" role="group" aria-label="Account views">{(['Positions', 'Orders', 'Journal'] as const).map(t => <button id={t === 'Journal' ? 'journal-tab' : undefined} aria-pressed={t === tab} className={t === tab ? 'selected' : ''} key={t} onClick={() => setTab(t)}>{t}{t === 'Positions' && open.length > 0 ? ` (${open.length})` : ''}</button>)}</div>
        {tab === 'Positions' ? open.length ? <div className="lz-table-wrap"><table><thead><tr><th>Position</th><th>Side</th><th>Contracts</th><th>Entry USD</th><th>Margin sats</th><th>Liquidation USD*</th><th>P&amp;L sats</th><th>Action</th></tr></thead><tbody>{open.map(p => { const isLong = p.long === trader, pnl = pnlAt(p, state.price) * (isLong ? 1 : -1), liq = liquidationPrice(p, isLong ? 'long' : 'short'); return <tr key={p.id}><td>#{p.id} BTC/USD</td><td className={isLong ? 'long' : 'short'}>{isLong ? 'Long' : 'Short'}</td><td>{p.quantity}</td><td>{number(p.entry)}</td><td>{number(isLong ? p.longMargin : p.shortMargin)}</td><td>{liq ? number(Math.round(liq)) : 'None'}</td><td className={pnl >= 0 ? 'long' : 'short'}>{signed(pnl)}</td><td><button disabled={!ready} onClick={() => act({ action: 'close', trader, positionId: p.id })}>Settle both sides</button></td></tr>; })}</tbody></table><p className="lz-caption">*Estimate before rounding. Either side reaching maintenance closes the pair. Scenario losses are capped at posted margin; this is not a live liquidation or exit order.</p></div> : <div className="lz-empty"><FileText size={28} /><h3>No open positions</h3><p>Place an order, then switch to Bob to take the other side.</p></div>
          : tab === 'Orders' ? state.orders.length ? <div className="lz-table-wrap"><table><thead><tr><th>Order</th><th>Trader</th><th>Side</th><th>Limit USD</th><th>Remaining</th><th>Action</th></tr></thead><tbody>{state.orders.map(o => <tr key={o.id}><td>#{o.id}</td><td>{o.trader}</td><td className={o.side}>{o.side}</td><td>{number(o.price)}</td><td>{o.remaining}</td><td><button disabled={!ready || o.trader !== trader} onClick={() => act({ action: 'cancel', trader, orderId: o.id })}>Cancel</button></td></tr>)}</tbody></table></div> : <div className="lz-empty"><p>No open orders. Submitted orders will appear here.</p></div>
          : <div className="lz-journal">
            <div className="lz-journal-tools">
              <button disabled={!ready && lock !== 'oversized'} onClick={exportJournal}><Download size={15} />{lock === 'oversized' ? 'Download original for recovery' : 'Export journal'}</button>
              <button disabled={!ready} onClick={() => input.current?.click()}>Import &amp; replay</button>
              <input ref={input} aria-label="Import journal" hidden type="file" accept="application/json,.json" disabled={!ready} onChange={e => {
                const file = e.target.files?.[0];
                e.target.value = '';
                void importJournal(file);
              }} />
              {lock === 'unreadable'
                ? <button onClick={() => void restart()}>Discard unreadable journal</button>
                : <button disabled={!ready || !commands.length} onClick={() => backupInput.current?.click()}>Verify backup &amp; restart</button>}
              <input ref={backupInput} aria-label="Verify journal backup" hidden type="file" accept="application/json,.json" disabled={!ready} onChange={e => {
                const file = e.target.files?.[0];
                e.target.value = '';
                void restart(file);
              }} />
            </div>
            {lock === 'oversized' && <p className="lz-caption">Read-only. The original exceeds the replay limit. Keep the recovery file before closing this tab.</p>}
            {ready && commands.length > 0 && <p className="lz-caption">To restart, export the journal, select the downloaded file for verification, then confirm.</p>}
            {state.events.length ? <ol>{state.events.slice().reverse().map((e, i) => <li key={e.seq} tabIndex={i === 0 ? -1 : undefined}><span>#{e.seq}</span>{e.message}</li>)}</ol> : <p className="lz-caption">Your orders, matches, and settlements will appear here. Exported journals can be replayed to recalculate the same balances.</p>}</div>}
      </section>
    </> : panel === 'Funding' ? <section className="lz-panel lz-info"><h2>Bitcoin trading. Lightning funding.</h2><p>Lightning is the funding and withdrawal network for Lazer. Trading happens in Lazer’s own order book.</p><div className="lz-rails">{[
      { name: 'Lightning', asset: 'BTC · sats', text: 'Lightning invoices for deposits and withdrawals. A local Bitcoin Core/LND round trip is verified: 100,000 sats in and 15,000 sats returned. App funding still needs a reconciled collateral bridge.', href: 'https://github.com/lightningnetwork/lnd', package: 'LND + invoices' },
    ].map(r => <article key={r.name}><Wallet size={24} /><h3>{r.name}</h3><strong>{r.asset}</strong><p>{r.text}</p><span className="lz-status">Transfers not connected</span><a href={r.href} target="_blank" rel="noreferrer">{r.package}<ExternalLink size={13} /></a></article>)}</div><p>Lightning invoice inspection tools are in the public repository. They validate encodings and network boundaries; they do not establish ownership or credit funds. Practice balances cannot be withdrawn.</p><a href="/legacy">Open the existing Testnet 4 wallet and order book →</a></section>
      : <section className="lz-panel lz-info"><h2>Trade the price of Bitcoin. Settle in sats.</h2><p>A long position gains sats when BTC/USD rises; a short gains sats when it falls. You post Bitcoin collateral instead of buying Bitcoin with a simulated dollar balance.</p><ol className="lz-guide"><li>As Alice, place a long limit order: $60,000, 100 contracts, 2× leverage.</li><li>Switch to Bob and place a short with the same price and size. The orders match and each side reserves 83,334 practice sats.</li><li>Press Price +5%. At $63,000, Alice’s unrealized gain is 7,936 sats and Bob’s loss is 7,936 sats.</li><li>Press Settle both sides. The gain and loss become realized; each trader’s unused margin becomes available.</li><li>Open the Journal to export or replay the complete sequence. Try larger price changes to exercise liquidations.</li></ol><h3>What this test environment proves</h3><p>Price and time priority, partial fills, collateral reservation, inverse P&amp;L, cancellation, and conservation of practice sats. Sessions are local to a browser tab and survive reloads. Alice and Bob are test roles you control. For two separate signed-in people, use <a href="/market">shared test rooms</a>; their order book and balances are saved on the server.</p><h3>What still has to be built</h3><p>Verified Lightning collateral, reliable price feeds, perpetual funding, live close orders, continuous liquidation workers, liquidity providers, and verified funding/withdrawal services. The current bilateral scenario settlement is a test mechanism, not a production perpetual contract.</p><a href="https://github.com/agammann/lazer/blob/main/docs/DERIVATIVES.md" target="_blank" rel="noreferrer">Read the build specification <ExternalLink size={14} /></a></section>}
    <div className="lz-message" role="status" aria-live="polite">{message || (lock ? 'Journal changes are paused.' : 'Ready to test. Start with an Alice long and a matching Bob short.')}</div>
    <footer className="lz-footer"><strong>Account ({trader})</strong><div><span>Available</span><b>{number(balance.available)} sats</b></div><div><span>Reserved</span><b>{number(balance.orderMargin + balance.positionMargin)} sats</b></div><div><span>Realized P&amp;L</span><b className={balance.realized >= 0 ? 'long' : 'short'}>{signed(balance.realized)} sats</b></div><button onClick={() => setPanel('Funding')}>Lightning<small>Transfers not connected</small></button><a href="/legacy">Legacy Testnet wallet<ExternalLink size={13} /></a></footer>
  </main>;
}
