import { OfflineBanner } from './OfflineBanner'
import { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import { useApp } from './ctx'
import { Back, Empty, Field, Spinner, useAction, ago } from './ui'

// ===== WALLET =====
export function Wallet({ onBack }: { onBack: () => void }) {
  const { toast } = useApp()
  const [bal, setBal] = useState<number | null>(null), [txns, setTxns] = useState<any[]>([]), [amt, setAmt] = useState(''), [busy, run] = useAction(toast)
  const load = useCallback(() => { api('/wallet').then(r => { setBal(r.balance); setTxns(r.transactions) }).catch(() => setBal(0)) }, [])
  useEffect(load, [load])
  const add = () => run(() => api('/wallet/add', 'POST', { amount: +amt, method: 'upi' })).then(r => { if (r) { setBal(r.balance); setAmt(''); load() } })
  return (
    <div className="page narrow"><div className="page-head"><button className="back" onClick={onBack}><Back /> Back</button><h1>Wallet</h1><span /></div>
      <div className="stat-card"><small>Balance</small><b className="fare">₹{bal ?? '…'}</b></div>
      <div className="grid2"><Field label="Add money"><input inputMode="numeric" value={amt} onChange={e => setAmt(e.target.value.replace(/\D/g, ''))} placeholder="₹ Amount" /></Field>
        <button className="btn" disabled={busy || !amt || +amt < 1} onClick={add} style={{marginTop:28}}>Add via UPI</button></div>
      <h3>Transactions</h3>
      {txns.length === 0 && <Empty title="No transactions" text="Your payments and top-ups will appear here." />}
      {txns.map(t => <div key={t.id} className={'notif' + (t.type === 'credit' ? ' credit' : ' debit')}>
        <b>{t.type === 'credit' ? '+' : '-'}₹{t.amount}</b><span>{t.note}</span><small className="muted">{t.method} · {ago(t.at)}</small></div>)}
    </div>)
}

// ===== DAILY PASS =====
export function DailyPass({ onBack }: { onBack: () => void }) {
  const { toast } = useApp()
  const [data, setData] = useState<any>(null), [busy, run] = useAction(toast)
  useEffect(() => { api('/pass').then(setData).catch(() => {}) }, [])
  const buy = (plan: string) => run(() => api('/pass/buy', 'POST', { plan })).then(r => { if (r) { toast(`${plan} pass activated!`); api('/pass').then(setData) } })
  if (!data) return <div className="page narrow"><div className="page-head"><button className="back" onClick={onBack}><Back /> Back</button><h1>Driver Pass</h1><span /></div><Spinner /></div>
  return (
    <div className="page narrow"><div className="page-head"><button className="back" onClick={onBack}><Back /> Back</button><h1>Driver Pass</h1><span /></div>
      {data.active ? <div className="stat-card green"><small>Active pass</small><b>{data.active.plan}</b><small>Expires {new Date(data.active.expiresAt).toLocaleString()}</small></div>
        : <p className="muted center">Buy a pass to go online. Zero commission — keep 100% of every fare.</p>}
      <div className="pass-grid">{data.plans.map((p: any) => <div key={p.id} className="pass-card">
        <b>₹{p.price}</b><span>{p.name}</span><small>{p.hours}h access</small>
        <button className="btn sm" disabled={busy || !!data.active} onClick={() => buy(p.id)}>Buy</button>
      </div>)}</div>
      <p className="fine center">Pass is deducted from your wallet balance. Add money first.</p>
    </div>)
}

// ===== REFERRALS =====
export function Referrals({ onBack }: { onBack: () => void }) {
  const [code, setCode] = useState('')
  const [input, setInput] = useState('')
  const [msg, setMsg] = useState(''), [err, setErr] = useState(''), [busy, run] = useAction(setErr)

  useEffect(() => {
    api('/referral/generate', 'POST').then((r: any) => { if (r?.code) setCode(r.code) })
  }, [])

  const apply = () => run(async () => {
    const r = await api('/referral/apply', 'POST', { code: input.trim().toUpperCase() })
    if (r?.reward) { setMsg(`₹${r.reward} added to your wallet!`); setInput('') }
  })

  const copy = () => { navigator.clipboard?.writeText(code); setMsg('Code copied!'); setTimeout(() => setMsg(''), 2000) }

  return (
    <div className="screen">
      <div className="top-bar"><button className="back" onClick={onBack}><Back /></button><b>Refer & Earn</b></div>
      <div className="referral-wrap">
        <div className="ref-code-box">
          <div className="rc-label">Your referral code</div>
          <div className="rc-code">{code || '...'}</div>
          <div className="rc-sub">Share with friends. Both get ₹50 wallet credit.</div>
          <button className="btn" style={{ marginTop: 16, background: '#fff', color: 'var(--p)', border: 'none' }} onClick={copy}>📋 Copy code</button>
        </div>
        <div className="card" style={{ padding: 16, marginTop: 8 }}>
          <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>Have a referral code?</h3>
          <div style={{ display: 'flex', gap: 8 }}>
            <input value={input} onChange={(e) => setInput(e.target.value.toUpperCase())} placeholder="Enter code" style={{ flex: 1 }} maxLength={12} />
            <button className="btn" disabled={!input.trim() || busy} onClick={apply}>{busy ? <Spinner /> : 'Apply'}</button>
          </div>
          {msg && <p style={{ color: 'var(--p)', fontWeight: 700, marginTop: 8 }}>{msg}</p>}
          {err && <p className="err">{err}</p>}
        </div>
        <div style={{ marginTop: 20, padding: 16, background: 'var(--ys)', borderRadius: 16 }}>
          <h4 style={{ margin: '0 0 8px', fontSize: 14, fontWeight: 700 }}>How it works</h4>
          {['Share your code with a friend', 'They sign up and enter your code', 'Both of you get ₹50 in your wallet', 'No limit — refer as many as you want'].map((txt, i) => (
            <div key={i} style={{ display: 'flex', gap: 10, marginBottom: 8, fontSize: 14 }}>
              <span style={{ width: 24, height: 24, borderRadius: '50%', background: 'var(--p)', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 800, flexShrink: 0 }}>{i + 1}</span>
              <span>{txt}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}


export function Reviews({ userId, onBack }: { userId: string; onBack: () => void }) {
  const [list, setList] = useState<any[] | null>(null)
  useEffect(() => { api(`/users/${userId}/reviews`).then(r => setList(r.reviews)).catch(() => setList([])) }, [userId])
  return (
    <div className="page narrow"><div className="page-head"><button className="back" onClick={onBack}><Back /> Back</button><h1>Reviews</h1><span /></div>
      {list === null && <Spinner />}
      {list?.length === 0 && <Empty title="No reviews yet" text="Reviews from trips will appear here." />}
      {list?.map(r => <div key={r.id} className="notif"><b>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</b><span>{r.text || <i className="muted">No comment</i>}</span><small className="muted">{r.fromName} · {ago(r.at)}</small></div>)}
    </div>)
}

// ===== SHARE TRIP =====
export function ShareTrip({ tripId }: { tripId: string }) {
  const { toast } = useApp()
  const [link, setLink] = useState<string | null>(null), [busy, run] = useAction(toast)
  const share = () => run(() => api(`/trips/${tripId}/share`, 'POST')).then(r => {
    if (r) { setLink(r.link); if (navigator.share) navigator.share({ title: 'Track my ride', url: window.location.origin + r.link }).catch(() => {}); else { navigator.clipboard?.writeText(window.location.origin + r.link); toast('Link copied!') } }
  })
  return <button className="btn sm ghost" disabled={busy} onClick={share}>{link ? 'Shared ✓' : 'Share trip'}</button>
}

// ===== RECEIPT =====
export function Receipt({ tripId, onBack }: { tripId: string; onBack: () => void }) {
  const [receipt, setReceipt] = useState<any>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    api(`/trips/${tripId}/receipt`).then((r: any) => { if (r?.receipt) setReceipt(r.receipt); else setErr('Could not load receipt') })
  }, [tripId])
  if (!receipt) return <div className="screen"><div className="top-bar"><button className="back" onClick={onBack}><Back /></button><b>Receipt</b></div><div style={{ padding: 32, textAlign: 'center' }}>{err || 'Loading...'}</div></div>
  const date = new Date(receipt.date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
  return (
    <div className="screen">
      <div className="top-bar"><button className="back" onClick={onBack}><Back /></button><b>Trip Receipt</b><button className="link-u" onClick={() => window.print()}>Print / PDF</button></div>
      <div className="receipt-wrap">
        <div className="receipt-card">
          <div className="receipt-head"><h2>Trip Receipt</h2><div className="rh-id">#{receipt.id.slice(-8).toUpperCase()} · {date}</div></div>
          <div className="receipt-body">
            <div className="receipt-row"><span>From</span><b>{receipt.from?.name ?? receipt.from ?? '—'}</b></div>
            <div className="receipt-row"><span>To</span><b>{receipt.to?.name ?? receipt.to ?? '—'}</b></div>
            {receipt.stops?.length > 0 && <div className="receipt-row"><span>Stops</span><b>{receipt.stops.length} stop{receipt.stops.length > 1 ? 's' : ''}</b></div>}
            <div className="receipt-row"><span>Vehicle</span><b>{receipt.vehicle?.type ?? '—'}</b></div>
            <div className="receipt-row"><span>Driver</span><b>{receipt.driver?.name ?? '—'}</b></div>
            <div className="receipt-row"><span>Base fare</span><b>₹{receipt.fare}</b></div>
            <div className="receipt-row" style={{ color: 'var(--p)' }}><span>Platform fee</span><b>₹0</b></div>
            <div className="receipt-row"><span>Taxes</span><b>₹0</b></div>
            {receipt.cancelFee > 0 && <div className="receipt-row" style={{ color: '#ef4444' }}><span>Cancellation fee</span><b>₹{receipt.cancelFee}</b></div>}
            <div className="receipt-total"><div><span>Total paid</span><div className="receipt-zero">Zero commission ✓</div></div><b>₹{receipt.total + (receipt.cancelFee ?? 0)}</b></div>
            <div style={{ marginTop: 16, padding: '10px 14px', background: 'var(--ys)', borderRadius: 12, fontSize: 13, color: 'var(--mute)', textAlign: 'center' }}>Payment mode: <b style={{ color: 'var(--ink)' }}>{receipt.paymentMode ?? 'Cash'}</b></div>
          </div>
        </div>
      </div>
    </div>
  )
}


export function Leaderboard({ onBack }: { onBack: () => void }) {
  const [data, setData] = useState<any>(null), [period, setPeriod] = useState('week')
  useEffect(() => { api(`/leaderboard?period=${period}`).then(setData).catch(() => {}) }, [period])
  return (
    <div className="page narrow"><div className="page-head"><button className="back" onClick={onBack}><Back /> Back</button><h1>Leaderboard</h1><span /></div>
      <div className="seg"><button className={period === 'week' ? 'on' : ''} onClick={() => setPeriod('week')}>This week</button><button className={period === 'month' ? 'on' : ''} onClick={() => setPeriod('month')}>This month</button></div>
      {!data && <Spinner />}
      {data?.leaderboard.map((d: any, i: number) => <div key={d.driverId} className="leader-row">
        <span className={'rank' + (i < 3 ? ' top' : '')}>{i + 1}</span>
        <div><b>{d.name}</b><small>{d.rides} rides · ★{d.rating || '—'}</small></div>
        <b className="fare">₹{d.earned}</b>
      </div>)}
      {data?.leaderboard.length === 0 && <Empty title="No rides yet" text="Complete rides to appear on the leaderboard." />}
    </div>)
}

// ===== DRIVER ANALYTICS =====
export function Analytics({ onBack }: { onBack: () => void }) {
  const [data, setData] = useState<any>(null)
  useEffect(() => { api('/driver/analytics').then(setData).catch(() => {}) }, [])
  if (!data) return <div className="page narrow"><Spinner /></div>
  const maxH = Math.max(...data.hourCounts, 1)
  return (
    <div className="page narrow"><div className="page-head"><button className="back" onClick={onBack}><Back /> Back</button><h1>Analytics</h1><span /></div>
      <div className="stat-row"><div><b>₹{data.month.earned}</b><small>This month</small></div><div><b>{data.month.rides}</b><small>Rides</small></div><div><b>₹{data.week.earned}</b><small>This week</small></div></div>
      <div className="stat-row"><div><b>{data.total.rides}</b><small>All time rides</small></div><div><b>₹{data.total.earned}</b><small>All time earned</small></div><div><b>₹{data.expenses}</b><small>Expenses (month)</small></div></div>
      <h3>Peak hours</h3><p className="muted">Most rides at {data.peakHour}:00</p>
      <div className="hour-chart">{data.hourCounts.map((c: number, i: number) => <div key={i} className="bar-col"><div className="bar" style={{ height: `${(c / maxH) * 100}%` }} /><small>{i}</small></div>)}</div>
      <h3>Top routes</h3>
      {data.topRoutes.map((r: any) => <div key={r.route} className="notif"><b>{r.route}</b><small>{r.count} rides</small></div>)}
    </div>)
}

// ===== SAVED PLACES =====
export function SavedPlaces({ onBack, onSelect }: { onBack: () => void; onSelect?: (p: { name: string; lat: number; lng: number }) => void }) {
  const { toast } = useApp()
  const [places, setPlaces] = useState<any[]>([]), [label, setLabel] = useState(''), [name, setName] = useState(''), [busy, run] = useAction(toast)
  useEffect(() => { api('/places').then(r => setPlaces(r.places)).catch(() => {}) }, [])
  const save = () => run(() => api('/places', 'POST', { label, name, lat: 17.4 + Math.random() * 0.1, lng: 78.4 + Math.random() * 0.1 })).then(r => {
    if (r) { toast('Saved'); setLabel(''); setName(''); api('/places').then(r => setPlaces(r.places)) }
  })
  const del = (l: string) => run(() => api(`/places/${l}`, 'DELETE')).then(() => api('/places').then(r => setPlaces(r.places)))
  return (
    <div className="page narrow"><div className="page-head"><button className="back" onClick={onBack}><Back /> Back</button><h1>Saved Places</h1><span /></div>
      {places.map(p => <div key={p.label} className="notif" onClick={() => onSelect?.(p)} style={{ cursor: onSelect ? 'pointer' : undefined }}>
        <b>{p.label === 'home' ? '🏠' : p.label === 'work' ? '🏢' : p.label === 'gym' ? '🏋️' : '📍'} {p.label}</b><span>{p.name}</span>
        <button className="btn sm ghost danger" onClick={e => { e.stopPropagation(); del(p.label) }}>Remove</button></div>)}
      <h3>Add a place</h3>
      <div className="grid2"><Field label="Label"><input value={label} onChange={e => setLabel(e.target.value)} placeholder="Home, Work, Gym…" maxLength={20} /></Field>
        <Field label="Place name"><input value={name} onChange={e => setName(e.target.value)} placeholder="Location name" maxLength={100} /></Field></div>
      <button className="btn sm" disabled={busy || !label || !name} onClick={save}>Save place</button>
    </div>)
}

// ===== WOMEN SAFETY MODE =====
export function WomenSafety({ onBack }: { onBack: () => void }) {
  const [enabled, setEnabled] = useState(false)
  const [contacts, setContacts] = useState<{ name: string; phone: string }[]>([])
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ name: '', phone: '' })
  const [msg, setMsg] = useState(''), [err, setErr] = useState(''), [busy, run] = useAction(setErr)

  useEffect(() => {
    api('/users/safety').then((r: any) => { if (r?.safety) { setEnabled(r.safety.enabled); setContacts(r.safety.contacts ?? []) } })
  }, [])

  const save = (en: boolean, ctcts: typeof contacts) => run(async () => {
    await api('/users/safety', 'POST', { enabled: en, contacts: ctcts })
    setMsg('Saved')
    setTimeout(() => setMsg(''), 2000)
  })

  const addContact = () => {
    if (!form.name.trim() || form.phone.length !== 10) return
    const next = [...contacts, { name: form.name.trim(), phone: form.phone }].slice(0, 3)
    setContacts(next); setForm({ name: '', phone: '' }); setAdding(false); save(enabled, next)
  }

  return (
    <div className="screen">
      <div className="top-bar"><button className="back" onClick={onBack}><Back /></button><b>Women Safety</b></div>
      <div className="safety-wrap">
        <div className="surge-free-banner" style={{ background: 'linear-gradient(135deg,#e91e8c,#c2185b)' }}>
          <h3>🛡️ Your safety first</h3>
          <p>Add up to 3 emergency contacts. They are notified instantly if you tap SOS during a ride.</p>
        </div>
        <div className="safety-toggle">
          <div><b>Women Safety Mode</b><br /><span style={{ fontSize: 13, color: 'var(--mute)' }}>Enable SOS alerts to your contacts</span></div>
          <div className={'toggle-sw' + (enabled ? ' on' : '')} onClick={() => { const n = !enabled; setEnabled(n); save(n, contacts) }} />
        </div>
        <h3 style={{ margin: '20px 0 8px', fontSize: 15, fontWeight: 700 }}>Emergency Contacts ({contacts.length}/3)</h3>
        {contacts.map((c, i) => (
          <div key={i} className="contact-card">
            <div style={{ width: 40, height: 40, borderRadius: '50%', background: 'var(--pt)', display: 'grid', placeItems: 'center', fontSize: 18 }}>👤</div>
            <div className="cc-info"><div className="cc-name">{c.name}</div><div className="cc-ph">{c.phone}</div></div>
            <button className="btn ghost" style={{ padding: '6px 12px', fontSize: 13 }} onClick={() => { const n = contacts.filter((_, j) => j !== i); setContacts(n); save(enabled, n) }}>Remove</button>
          </div>
        ))}
        {contacts.length < 3 && !adding && <button className="btn big" style={{ marginTop: 12 }} onClick={() => setAdding(true)}>+ Add contact</button>}
        {adding && (
          <div className="card" style={{ marginTop: 12, padding: 16 }}>
            <Field label="Name"><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Contact name" /></Field>
            <Field label="Phone"><input inputMode="numeric" maxLength={10} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, '') })} placeholder="10-digit mobile" /></Field>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button className="btn big" onClick={addContact} disabled={!form.name || form.phone.length !== 10}>{busy ? <Spinner /> : 'Save'}</button>
              <button className="btn ghost" onClick={() => setAdding(false)}>Cancel</button>
            </div>
          </div>
        )}
        {msg && <p style={{ color: 'var(--p)', fontWeight: 700, marginTop: 8 }}>{msg}</p>}
        {err && <p className="err">{err}</p>}
      </div>
    </div>
  )
}


export function DarkModeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  const toggle = () => { const next = !dark; setDark(next); document.documentElement.dataset.theme = next ? 'dark' : 'light'; api('/preferences/theme', 'POST', { theme: next ? 'dark' : 'light' }).catch(() => {}) }
  return <div className="toggle-row"><span>Dark mode</span><label className="switch"><input type="checkbox" checked={dark} onChange={toggle} /><i /></label></div>
}

// ===== TRIP PAYMENT =====
export function TripPayment({ tripId, fare, onDone }: { tripId: string; fare: number; onDone: () => void }) {
  const { toast } = useApp()
  const [method, setMethod] = useState('cash'), [busy, run] = useAction(toast)
  const pay = () => run(() => api('/trip-pay', 'POST', { tripId, method })).then(r => { if (r) { toast(`Paid ₹${fare} via ${method}`); onDone() } })
  return (
    <div className="pay-card">
      <b>Pay ₹{fare}</b>
      <div className="seg"><button className={method === 'cash' ? 'on' : ''} onClick={() => setMethod('cash')}>Cash</button><button className={method === 'upi' ? 'on' : ''} onClick={() => setMethod('upi')}>UPI</button><button className={method === 'wallet' ? 'on' : ''} onClick={() => setMethod('wallet')}>Wallet</button></div>
      <button className="btn" disabled={busy} onClick={pay}>Confirm payment</button>
    </div>)
}

// ===== MULTI-STOP =====
export function AddStop({ tripId }: { tripId: string }) {
  const { toast } = useApp()
  const [name, setName] = useState(''), [show, setShow] = useState(false), [busy, run] = useAction(toast)
  const add = () => run(() => api(`/trips/${tripId}/stops`, 'POST', { name, lat: 17.4 + Math.random() * 0.05, lng: 78.4 + Math.random() * 0.05 })).then(r => { if (r) { toast('Stop added'); setName(''); setShow(false) } })
  if (!show) return <button className="btn sm ghost" onClick={() => setShow(true)}>+ Add stop</button>
  return <div className="grid2"><input value={name} onChange={e => setName(e.target.value)} placeholder="Stop name" maxLength={100} /><button className="btn sm" disabled={busy || !name} onClick={add}>Add</button></div>
}

// ===== ADMIN PANEL =====
export function AdminPanel({ onBack }: { onBack: () => void }) {
  const { toast } = useApp()
  const [tab, setTab] = useState<'stats' | 'users' | 'drivers' | 'trips' | 'sos'>('stats')
  const [stats, setStats] = useState<any>(null), [users, setUsers] = useState<any[]>([]), [drivers, setDrivers] = useState<any[]>([]), [trips, setTrips] = useState<any[]>([]), [sos, setSos] = useState<any[]>([])
  const [, run] = useAction(toast)
  useEffect(() => {
    if (tab === 'stats') api('/admin/stats').then(setStats).catch(e => toast(e.message))
    if (tab === 'users') api('/admin/users').then(r => setUsers(r.users)).catch(e => toast(e.message))
    if (tab === 'drivers') api('/admin/drivers').then(r => setDrivers(r.drivers)).catch(e => toast(e.message))
    if (tab === 'trips') api('/admin/trips').then(r => setTrips(r.trips)).catch(e => toast(e.message))
    if (tab === 'sos') api('/admin/sos').then(r => setSos(r.alerts)).catch(e => toast(e.message))
  }, [tab, toast])
  const verify = (uid: string, v: boolean) => run(() => api(`/admin/drivers/${uid}/verify`, 'POST', { verified: v })).then(() => { toast(v ? 'Verified' : 'Unverified'); api('/admin/drivers').then(r => setDrivers(r.drivers)) })
  return (
    <div className="page narrow"><div className="page-head"><button className="back" onClick={onBack}><Back /> Back</button><h1>Admin</h1><span /></div>
      <div className="seg sm">{(['stats', 'users', 'drivers', 'trips', 'sos'] as const).map(t => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>
      {tab === 'stats' && stats && <div className="admin-stats">
        <div className="stat-row"><div><b>{stats.users}</b><small>Users</small></div><div><b>{stats.drivers}</b><small>Drivers</small></div><div><b>{stats.verifiedDrivers}</b><small>Verified</small></div></div>
        <div className="stat-row"><div><b>{stats.tripsTotal}</b><small>Total trips</small></div><div><b>{stats.tripsToday}</b><small>Today</small></div><div><b>{stats.tripsWeek}</b><small>This week</small></div></div>
        <div className="stat-row"><div><b>{stats.completedTrips}</b><small>Completed</small></div><div><b>₹{stats.totalRevenue}</b><small>Pass revenue</small></div><div><b>{stats.activePasses}</b><small>Active passes</small></div></div>
        <div className="stat-row"><div><b>{stats.postsActive}</b><small>Active posts</small></div><div><b>{stats.sosTotal}</b><small>SOS alerts</small></div><div /></div>
      </div>}
      {tab === 'users' && <div>{users.map(u => <div key={u.id} className="notif"><b>{u.name}</b><span>{u.phone} · {u.role} · ★{u.rating || '—'}</span></div>)}</div>}
      {tab === 'drivers' && <div>{drivers.map(d => <div key={d.userId} className="notif"><b>{d.name}</b><span>{d.vehicle} · {d.plate} · {d.verified ? '✓ Verified' : 'Pending'}</span>
        {!d.verified && <button className="btn sm" onClick={() => verify(d.userId, true)}>Verify</button>}
        {d.verified && <button className="btn sm ghost danger" onClick={() => verify(d.userId, false)}>Unverify</button>}
      </div>)}</div>}
      {tab === 'trips' && <div>{trips.map(t => <div key={t.id} className="notif"><b>{t.from?.name} → {t.to?.name}</b><span>₹{t.fare} · {t.status} · {t.riderName} → {t.driverName}</span><small className="muted">{ago(t.createdAt)}</small></div>)}</div>}
      {tab === 'sos' && <div>{sos.length === 0 && <Empty title="No SOS alerts" text="" />}{sos.map((s: any) => <div key={s.id} className="notif new"><b>SOS: {s.userName}</b><span>Lat {s.lat?.toFixed(4)}, Lng {s.lng?.toFixed(4)}</span><small className="muted">{ago(s.at)}</small></div>)}</div>}
    </div>)
}

// ===== SURGE-FREE BADGE =====
export function SurgeFreeBadge() {
  return <div className="surge-free"><span>⚡</span> No surge pricing — ever</div>
}
