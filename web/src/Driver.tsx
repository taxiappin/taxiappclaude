import { useEffect, useRef, useState } from 'react'
import { api, inr } from './api'
import { useApp } from './ctx'
import MapView, { type Mk } from './MapView'
import { buildRoute } from '../../shared/route-geo'
import TopBar from './TopBar'
import { Banner, LocCard, SosButton, addressOf } from './HomeUI'
import RateCalc, { defaultCosts } from './RateCalc'
import { fmtDay, fmtTime } from './RouteUI'
import { HYD } from './places'
import type { Costs, Post, Trip, VType } from './types'
import { Back, Chip, Field, Ic, Img, Sheet, Spinner, VNAME, useAction, vimg } from './ui'

const DEF: Record<VType, [number, number]> = { bike: [7, 30], auto: [14, 50], car: [18, 90], truck: [28, 250] }
const CATS: { k: string; label: string; type: VType }[] = [
  { k: 'car', label: 'Car', type: 'car' }, { k: 'motorcycle', label: 'Motorcycle', type: 'bike' }, { k: 'scooty', label: 'Scooty', type: 'bike' }, { k: 'microvan', label: 'Micro-Van', type: 'truck' },
  { k: 'auto', label: 'Auto', type: 'auto' }, { k: 'medvan', label: 'Medical Van', type: 'truck' }, { k: 'other', label: 'Other Fleet', type: 'truck' },
]
const SAMPLE = [5, 10, 20]
const fareOf = (km: number, k: number, m: number) => Math.max(Math.round(m), Math.round(km * k))
const nav = (p: { lat: number | null; lng: number | null }) => p.lat != null ? `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}` : '#'

export function DriverHome() {
  const { user, trip, toast, setUser, t, setTrip, open, openChatWith, setMode, goTab } = useApp()
  const dp = user.driver
  const [inbox, setInbox] = useState<Trip[]>([]), [busy, run] = useAction(toast), [otp, setOtp] = useState('')
  const mine = trip && trip.driver?.id === user.id ? trip : null
  const online = !!dp?.online
  const [pos, setPos] = useState<{ lat: number; lng: number }>({ lat: dp?.lat ?? HYD.lat, lng: dp?.lng ?? HYD.lng })
  const last = useRef(0)

  useEffect(() => { // share live location while online
    if (!online || !navigator.geolocation) return
    const id = navigator.geolocation.watchPosition((p) => {
      const c = { lat: p.coords.latitude, lng: p.coords.longitude }; setPos(c)
      if (Date.now() - last.current > 4000) { last.current = Date.now(); api('/driver/location', 'POST', c).catch(() => {}) }
    }, () => {}, { enableHighAccuracy: true, maximumAge: 3000 })
    return () => navigator.geolocation.clearWatch(id)
  }, [online])
  useEffect(() => {
    if (mine && mine.status !== 'requested') { setInbox([]); return }
    let live = true; const load = () => api('/driver/inbox').then((r) => live && setInbox(r.trips)).catch(() => {})
    load(); const i = setInterval(load, 3000); return () => { live = false; clearInterval(i) }
  }, [mine?.id, trip?.updatedAt])

  if (!dp || dp.kyc !== 'verified') return <DriverRegister startAt={dp ? 3 : 1} onCancel={() => setMode('rider')} />
  const toggle = () => run(async () => { if (!online) await api('/driver/location', 'POST', pos); return api('/driver/online', 'PUT', { online: !online }) }).then((r) => r && setUser({ ...user, driver: { ...dp, online: r.online, lat: pos.lat, lng: pos.lng } }))
  const act = (id: string, a: string, body?: object) => run(() => api(`/trips/${id}/${a}`, 'POST', body)).then((r) => { if (r) { setTrip(r.trip); setOtp(''); setInbox((x) => x.filter((i) => i.id !== id)); if (r.trip.status === 'scheduled') { toast('Booking accepted. Find it under Jobs, Scheduled.') } else if (['accepted', 'arrived', 'started'].includes(r.trip.status)) { goTab('rides', 'live') } } })
  const list = mine?.status === 'requested' ? [mine] : inbox
  const hasPts = mine && mine.from.lat != null && mine.to.lat != null
  const markers: Mk[] = [{ id: 'me', kind: 'me', lat: pos.lat, lng: pos.lng },
    ...(mine && mine.status !== 'requested' && hasPts ? [{ id: 'from', kind: 'from' as const, lat: mine.from.lat!, lng: mine.from.lng! }, { id: 'to', kind: 'to' as const, lat: mine.to.lat!, lng: mine.to.lng! }] : [])]
  const fit = (mine && hasPts ? [[mine.from.lat, mine.from.lng], [mine.to.lat, mine.to.lng], [pos.lat, pos.lng]] : [[pos.lat, pos.lng]]) as [number, number][]
  const showMain = !mine || ['completed', 'cancelled', 'requested'].includes(mine.status)
  const idle = showMain && !mine && list.length === 0
  const prefs = dp.prefs
  const switchOnOff = () => { if (!online) { open({ k: 'prefs' }); return } run(() => api('/driver/online', 'PUT', { online: false })).then((r) => r && setUser({ ...user, driver: { ...dp, online: r.online } })) }
  const gps = () => navigator.geolocation?.getCurrentPosition((p) => setPos({ lat: p.coords.latitude, lng: p.coords.longitude }), () => {}, { timeout: 4000 })
  return (
    <div className={'home' + (idle ? '' : ' focus')}>
      <div className="home-top">
        <TopBar flow />
        <LocCard address={addressOf(pos.lat, pos.lng)} onLocate={gps} />
        <div className="banner-wrap"><Banner driver /></div>
      </div>
      <div className="map-wrap">
        <MapView markers={markers.map((m) => (m.id === 'me' ? { ...m, label: online ? 'Online' : 'Offline' } : m))} center={[pos.lat, pos.lng]} fit={fit} route={mine && mine.from.lat != null && mine.to.lat != null && !['completed','cancelled','requested'].includes(mine.status) ? buildRoute(mine.status === 'started' ? mine.from.lat : pos.lat, mine.status === 'started' ? mine.from.lng! : pos.lng, mine.status === 'started' ? mine.to.lat! : mine.from.lat, mine.status === 'started' ? mine.to.lng! : mine.from.lng!) : undefined} padBottom={idle ? 120 : 260} locateBottom={idle ? 150 : 14} />
        {mine && !['completed', 'cancelled', 'requested'].includes(mine.status) && <SosButton tripId={mine.id} pos={pos} />}
      </div>
      {idle && online ? (
        <Sheet tall>
          <IncomingPanel inbox={inbox} onAct={act} prefs={prefs} onToggle={switchOnOff} busy={busy} />
        </Sheet>
      ) : idle ? (
        <div className="status-card" role="group" aria-label="Availability">
          <span className="sc-ic"><Ic n="car" size={26} /></span>
          <div className="sc-t"><b>{online ? 'ONLINE' : 'OFFLINE'}</b><button className="sc-link" onClick={() => open({ k: 'earn' })}>My earnings and expenses <span aria-hidden>›</span></button>
            <button className="sc-pref" onClick={() => open({ k: 'prefs' })}>{{ local: 'Local', intercity: 'Intercity', flexible: 'All routes' }[prefs.range]} · {prefs.radius} km ›</button></div>
          <div className="sc-sw"><span>OFF</span><button className={'switch' + (online ? ' on' : '')} role="switch" aria-checked={online} onClick={switchOnOff} disabled={busy} aria-label={t('goOnline')}><i /></button><span>ON</span></div>
        </div>
      ) : (
      <Sheet tall>
        {showMain ? (
          <>
            <div className="toggle-row">
              <div><h2>{online ? t('online') : t('offline')}</h2><small className="muted">{inr(dp.ratePerKm)}/km · min {inr(dp.minFare)} · {VNAME[dp.vehicleType]}</small></div>
              <button className={'switch' + (online ? ' on' : '')} role="switch" aria-checked={online} onClick={switchOnOff} disabled={busy} aria-label={t('goOnline')}><i /></button>
            </div>
            <button className="link-row" onClick={() => open({ k: 'earn' })}>My earnings and expenses <span aria-hidden>›</span></button>
            {mine && mine.status !== 'requested' && <div className="fare-card"><div><small>{mine.status === 'completed' ? 'You earned' : t('cancelled')}</small><b>{mine.status === 'completed' ? inr(mine.fare) : '—'}</b></div><div><span>{mine.status === 'completed' ? '0% commission. All yours.' : mine.cancelReason ?? ''}</span></div><button className="btn" onClick={() => setTrip(null)}>OK</button></div>}
            {(online || list.length > 0) && <><h3 className="h">{online ? t('incoming') : 'Booking requests'} <small>{list.length}</small></h3>
              {!list.length && <p className="muted center pad">Waiting for riders nearby…</p>}
              {list.map((r) => (
                <div className="req" key={r.id}>
                  <div className="req-top"><b>{r.rider.name}</b><span className="big-fare">{inr(r.fare)}</span></div>
                  <div className="route-line"><i className="d from" />{r.from.name}</div><div className="route-line"><i className="d to" />{r.to.name}</div>
                  {r.scheduledFor && <span className="tag sched">Scheduled · {fmtDay(r.scheduledFor)}, {fmtTime(new Date(r.scheduledFor).getTime())}</span>}
                  <small className="muted">{r.km} km · you keep 100% · booked directly with you</small>
                  <div className="row2"><button className="btn ghost" disabled={busy} onClick={() => act(r.id, 'reject', { reason: 'Driver declined' })}>{t('reject')}</button><button className="btn" disabled={busy} onClick={() => act(r.id, 'accept')}>{r.scheduledFor ? 'Accept booking' : t('accept')}</button></div>
                </div>))}</>}
            {!online && <p className="muted center pad">Go online to start receiving ride requests.</p>}
          </>
        ) : (
          <>
            <div className="live-title"><h2>{({ accepted: 'Pick up ' + mine!.rider.name, arrived: 'Waiting for ' + mine!.rider.name, started: t('started') } as Record<string, string>)[mine!.status]}</h2><span className={'pulse ' + mine!.status} /></div>
            <div className="req"><div className="req-top"><b>{mine!.rider.name}</b><span className="big-fare">{inr(mine!.fare)}</span></div>
              <div className="route-line"><i className="d from" />{mine!.from.name}</div><div className="route-line"><i className="d to" />{mine!.to.name}</div></div>
            <button className="btn big" onClick={() => goTab('rides', 'live')}>Open live ride</button>
          </>)}
      </Sheet>
      )}
    </div>)
}

// 5-step driver registration: vehicle, rate card, documents, payout, review
const STEP_META = [
  { icon: '🚗', title: 'Your vehicle', sub: 'Tell us what you drive' },
  { icon: '💰', title: 'Set your fare', sub: 'You keep 100% of every trip' },
  { icon: '📋', title: 'Documents', sub: 'Driving licence & RC' },
  { icon: '🏦', title: 'Payout', sub: 'Where to send your money' },
  { icon: '✅', title: 'Review', sub: 'Confirm and submit' },
]

export function DriverRegister({ startAt = 1, onCancel }: { startAt?: number; onCancel?: () => void }) {
  const { user, setUser, toast, setMode, t } = useApp()
  const dp = user.driver
  const [step, setStep] = useState(startAt)
  const [f, setF] = useState({ category: dp?.category ?? 'auto', brand: dp?.brand ?? '', model: dp?.model ?? '', plate: dp?.plate ?? '', color: dp?.color ?? '', fuel: dp?.fuel || 'Petrol', ratePerKm: dp?.ratePerKm ?? DEF.auto[0], minFare: dp?.minFare ?? DEF.auto[1], costs: (dp?.costs ?? null) as Costs | null, licenseNo: '', rcNo: '', insuranceExpiry: '', upi: dp?.upi ?? '' })
  const [busy, run] = useAction(toast)
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }))
  const vt = CATS.find((c) => c.k === f.category)?.type ?? 'auto'
  const goBack = () => step > 1 && step !== startAt ? setStep(step - 1) : onCancel?.()
  const saveProfile = () => run(() => api('/driver/profile', 'PUT', { category: f.category, brand: f.brand, model: f.model, plate: f.plate, color: f.color, fuel: f.fuel, ratePerKm: f.ratePerKm, minFare: f.minFare, costs: f.costs ?? undefined })).then((r) => { if (r) { setUser(r.user); setStep(3) } })
  const submit = () => run(() => api('/driver/kyc', 'POST', { licenseNo: f.licenseNo, rcNo: f.rcNo, insuranceExpiry: f.insuranceExpiry, upi: f.upi })).then((r) => { if (r) { setUser(r.user); setMode('driver'); toast(r.user.driver.kyc === 'verified' ? 'You are verified. Go online to start earning.' : 'Documents received. We will verify them shortly.') } })
  const sm = STEP_META[step - 1]
  return (
    <div className="page reg">
      <div className="reg-top"><button className="back" onClick={goBack}><Back /> {step > 1 && step !== startAt ? 'Back' : 'Cancel'}</button><span /></div>
      <div className="bars2">{[1,2,3,4,5].map((n) => <i key={n} className={n < step ? 'done' : n === step ? 'on' : ''} />)}</div>
      <div className="reg-hero">
        <div className="rh-step">Step {step} of 5</div>
        <h2>{sm.icon} {sm.title}</h2>
        <p>{sm.sub}</p>
      </div>
      {step === 1 && <>
        <h3 className="h">Vehicle type</h3>
        <div className="cats2">{CATS.map((c) => <button key={c.k} type="button" className={'cat2' + (f.category === c.k ? ' on' : '')} onClick={() => set({ category: c.k, ratePerKm: DEF[c.type][0], minFare: DEF[c.type][1] })}><img className="vimg" src={vimg(c.type)} alt="" /><b>{c.label}</b></button>)}</div>
        <div style={{height:16}} />
        <h3 className="h">Specifications</h3>
        <div className="spec-grid">
          <Field label="Brand"><input value={f.brand} onChange={(e) => set({ brand: e.target.value })} placeholder="Bajaj" list="brands" /></Field>
          <Field label="Model"><input value={f.model} onChange={(e) => set({ model: e.target.value })} placeholder="RE" /></Field>
          <Field label="Colour"><input value={f.color} onChange={(e) => set({ color: e.target.value })} placeholder="Yellow" /></Field>
          <Field label="Number plate"><input value={f.plate} onChange={(e) => set({ plate: e.target.value.toUpperCase() })} placeholder="TS09 AB 1234" autoCapitalize="characters" /></Field>
        </div>
        <datalist id="brands">{['Bajaj','Maruti Suzuki','Hyundai','Tata','Mahindra','Honda','Hero','TVS','Toyota','Piaggio'].map((b) => <option key={b} value={b} />)}</datalist>
        <div className="field"><span>Fuel type</span><div className="fuel-chips">{['Electric','Petrol','Diesel','CNG'].map((x) => <Chip key={x} on={f.fuel === x} onClick={() => set({ fuel: x })}>{x}</Chip>)}</div></div>
        <div style={{height:8}} />
        <button className="btn big" disabled={!f.plate.trim() || !f.model.trim()} onClick={() => setStep(2)}>Continue →</button>
      </>}
      {step === 2 && <>
        <p className="muted" style={{marginBottom:16}}>You set your own fare based on your vehicle's running costs. Riders see it before booking — and you keep every rupee.</p>
        <RateCalc type={vt} costs={f.costs} onCosts={(c) => set({ costs: c })} onApply={(r) => set({ ratePerKm: r })} rate={f.ratePerKm} />
        <Field label={`Rate per km: ₹${f.ratePerKm}`}><input type="range" min={3} max={60} value={f.ratePerKm} onChange={(e) => set({ ratePerKm: +e.target.value })} /></Field>
        <Field label={`Minimum fare: ₹${f.minFare}`}><input type="range" min={0} max={500} step={10} value={f.minFare} onChange={(e) => set({ minFare: +e.target.value })} /></Field>
        <div className="sample">{SAMPLE.map((km) => <div key={km}><small>{km} km</small><b>{inr(fareOf(km, f.ratePerKm, f.minFare))}</b></div>)}</div>
        <div className="step-nav"><button className="btn ghost" onClick={() => setStep(1)}>Back</button><button className="btn" disabled={busy} onClick={saveProfile}>{busy ? <Spinner /> : 'Save & continue'}</button></div>
      </>}
      {step === 3 && <>
        <div className="doc-card">
          <div className="dc-head"><div className="dc-icon">🪪</div><div><h4>Driving licence</h4><small>As on your DL card</small></div></div>
          <Field label="Licence number"><input value={f.licenseNo} onChange={(e) => set({ licenseNo: e.target.value.toUpperCase() })} placeholder="TS0920250001234" /></Field>
        </div>
        <div className="doc-card">
          <div className="dc-head"><div className="dc-icon">📄</div><div><h4>Vehicle RC</h4><small>Registration certificate number</small></div></div>
          <Field label="RC number"><input value={f.rcNo} onChange={(e) => set({ rcNo: e.target.value.toUpperCase() })} placeholder={f.plate || 'TS09AB1234'} /></Field>
        </div>
        <div className="doc-card">
          <div className="dc-head"><div className="dc-icon">🛡️</div><div><h4>Insurance</h4><small>Optional but recommended</small></div></div>
          <Field label="Insurance valid until"><input type="date" value={f.insuranceExpiry} onChange={(e) => set({ insuranceExpiry: e.target.value })} /></Field>
        </div>
        <div style={{height:8}} />
        <button className="btn big" disabled={!f.licenseNo || !f.rcNo} onClick={() => setStep(4)}>Continue →</button>
      </>}
      {step === 4 && <>
        <div className="payout-info"><b>How you get paid</b>Riders pay you directly in cash or UPI. Add your UPI ID for daily pass refunds and any platform bonuses.</div>
        <Field label="UPI ID" hint="Example: ramesh@okbank"><input value={f.upi} onChange={(e) => set({ upi: e.target.value.trim() })} placeholder="name@bank" autoCapitalize="none" /></Field>
        <div className="step-nav"><button className="btn ghost" onClick={() => setStep(3)}>Back</button><button className="btn" onClick={() => setStep(5)}>Continue</button></div>
      </>}
      {step === 5 && <>
        <div className="review-block"><div className="rb-label">Vehicle</div><div className="rv"><img className="vimg" src={vimg(vt)} alt="" style={{width:56,height:40,objectFit:'contain'}} /><div><div className="rb-val">{CATS.find((c) => c.k === f.category)?.label}: {f.brand} {f.model}</div><div className="rb-sub">{f.plate} · {f.color || '—'} · {f.fuel}</div></div></div></div>
        <div className="review-block"><div className="rb-label">Rate card</div><div className="rb-val">₹{f.ratePerKm}/km</div><div className="rb-sub">Minimum fare ₹{f.minFare}</div></div>
        <div className="review-block"><div className="rb-label">Documents</div><div className="rb-val">{f.licenseNo}</div><div className="rb-sub">RC: {f.rcNo}{f.insuranceExpiry ? ` · Insurance until ${f.insuranceExpiry}` : ''}</div></div>
        <div className="review-block"><div className="rb-label">Payout UPI</div><div className="rb-val">{f.upi || 'Not added'}</div></div>
        <div className="step-nav"><button className="btn ghost" onClick={() => setStep(4)}>Back</button><button className="btn" disabled={busy} onClick={submit}>{busy ? <Spinner /> : '✓ Submit for verification'}</button></div>
      </>}
    </div>)
}

const EXP = ['fuel', 'maintenance', 'toll', 'parking', 'other']
export function Earnings({ onBack }: { onBack: () => void }) {
  const { user, setUser, toast, t } = useApp()
  const dp = user.driver!
  type Sum = { amount: number; trips: number; expenses: number; net: number }
  const [e, setE] = useState<{ today: Sum; week: Sum; commission: number } | null>(null)
  const [ex, setEx] = useState<{ id: string; amount: number; category: string; note: string; at: number }[]>([])
  const [k, setK] = useState(dp.ratePerKm), [m, setM] = useState(dp.minFare), [costs, setCosts] = useState<Costs | null>(dp.costs), [busy, run] = useAction(toast)
  const [amt, setAmt] = useState(''), [cat, setCat] = useState('fuel'), [note, setNote] = useState('')
  const load = () => { api('/driver/earnings').then(setE).catch(() => {}); api('/driver/expenses').then((r) => setEx(r.expenses)).catch(() => {}) }
  useEffect(load, [])
  const save = () => run(() => api('/driver/profile', 'PUT', { ...dp, ratePerKm: k, minFare: m, costs: costs ?? undefined })).then((r) => { if (r) { setUser(r.user); toast('Rate card updated') } })
  const add = () => run(() => api('/driver/expenses', 'POST', { amount: amt, category: cat, note })).then((r) => { if (r) { setAmt(''); setNote(''); load() } })
  return (
    <div className="page narrow"><div className="page-head"><button className="back" onClick={onBack}><Back /> Back</button><h1>{t('earn')}</h1><span /></div>
      <div className="kpis"><div className="kpi us"><small>{t('today')}</small><b>{inr(e?.today.net ?? 0)}</b><span>net · earned {inr(e?.today.amount ?? 0)} · spent {inr(e?.today.expenses ?? 0)} · {e?.today.trips ?? 0} {e?.today.trips === 1 ? 'trip' : 'trips'}</span></div>
        <div className="kpi"><small>{t('week')}</small><b>{inr(e?.week.net ?? 0)}</b><span>net · earned {inr(e?.week.amount ?? 0)} · spent {inr(e?.week.expenses ?? 0)}</span></div></div>
      <div className="fare-card"><div><small>{t('commission')}</small><b>₹0</b></div><div><span>You keep every fare. Pass pricing arrives in the next release.</span></div></div>
      <h3 className="h">Expenses</h3>
      <div className="inline"><input inputMode="numeric" placeholder="Amount ₹" value={amt} onChange={(ev) => setAmt(ev.target.value.replace(/[^\d.]/g, ''))} aria-label="Amount" /><button className="btn" disabled={busy || !amt} onClick={add}>Add</button></div>
      <div className="chips">{EXP.map((c) => <Chip key={c} on={cat === c} onClick={() => setCat(c)}>{c[0].toUpperCase() + c.slice(1)}</Chip>)}</div>
      <input placeholder="Note (optional)" maxLength={80} value={note} onChange={(ev) => setNote(ev.target.value)} aria-label="Note" />
      {ex.map((x) => <div className="exp" key={x.id}><div><b>{x.category[0].toUpperCase() + x.category.slice(1)}</b><small className="muted">{new Date(x.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}{x.note ? ' · ' + x.note : ''}</small></div><b>−{inr(x.amount)}</b><button className="x" aria-label="Delete expense" onClick={() => api(`/driver/expenses/${x.id}`, 'DELETE').then(load)}>✕</button></div>)}
      <h3 className="h">{t('myRate')}</h3>
      <RateCalc type={dp.vehicleType} costs={costs} onCosts={setCosts} onApply={setK} rate={k} />
      <Field label={`${t('perKm')}: ₹${k}`}><input type="range" min={3} max={60} value={k} onChange={(ev) => setK(+ev.target.value)} /></Field>
      <Field label={`${t('minFare')}: ₹${m}`}><input type="range" min={0} max={500} step={10} value={m} onChange={(ev) => setM(+ev.target.value)} /></Field>
      <div className="sample">{SAMPLE.map((km) => <div key={km}><small>{km} km</small><b>{inr(fareOf(km, k, m))}</b></div>)}</div>
      <button className="btn big" disabled={busy || (k === dp.ratePerKm && m === dp.minFare && JSON.stringify(costs) === JSON.stringify(dp.costs))} onClick={save}>{t('save')}</button></div>)
}
export { Img }

/** Live requests for an online driver: direct on-demand bookings from the map, instant and scheduled requests from the Market. Sample cards show until real ones arrive. */
function IncomingPanel({ inbox, onAct, prefs, onToggle, busy }: { inbox: Trip[]; onAct: (id: string, a: string, body?: object) => void; prefs: { range: string; mode: string; radius: number }; onToggle: () => void; busy: boolean }) {
  const { toast, setTrip, goTab } = useApp()
  const [reqs, setReqs] = useState<Post[] | null>(null)
  useEffect(() => { let live = true; const load = () => api('/posts?kind=request&scope=open&share=all').then((r) => live && setReqs(r.posts)).catch(() => live && setReqs([])); load(); const i = setInterval(load, 5000); return () => { live = false; clearInterval(i) } }, [])
  const [b2, run] = useAction(toast)
  const accept = (p: Post) => run(() => api(`/posts/${p.id}/accept`, 'POST')).then((r) => { if (r) { toast('Accepted. The ride is in Jobs.'); setReqs((x) => (x ?? []).filter((y) => y.id !== p.id)); goTab('rides', p.now ? undefined : 'scheduled') } })
  const real = inbox.length + (reqs?.length ?? 0)
  const left = (iso?: string | null) => { if (!iso) return ''; const m = Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / 60000)); return m ? `${m} min left` : 'expired' }
  const samples = [
    { k: 'od', t: 'On-demand', r: 'Banjara Hills → Hitech City', f: 180, d: '10.8 km · 2 min away', s: 'Rider tapped your vehicle on the map' },
    { k: 'now', t: 'Instant request', r: 'Ameerpet → Gachibowli', f: 210, d: '13.7 km · expires in 12 min', s: 'Posted from the Request tab' },
    { k: 'sched', t: 'Scheduled request', r: 'Uppal → Warangal · tomorrow 7 am', f: 1480, d: '164.8 km · intercity', s: 'Carpool seat request' }]
  return (
    <div className="incoming">
      <div className="toggle-row"><div><h2>Online</h2><small className="muted">{prefs.range === 'flexible' ? 'All routes' : prefs.range === 'local' ? 'Local' : 'Intercity'} · {prefs.radius} km · {prefs.mode === 'both' ? 'instant and scheduled' : prefs.mode === 'now' ? 'instant only' : 'scheduled only'}</small></div>
        <button className="switch on" role="switch" aria-checked="true" onClick={onToggle} disabled={busy} aria-label="Go offline"><i /></button></div>
      <div className="sec-row"><h3 className="h">Incoming now</h3><span className="pill">{real}</span></div>
      {inbox.map((r) => (
        <div className="inc-card" key={r.id}><div className="inc-top"><span className={'inc-type ' + (r.scheduledFor ? 'sched' : 'od')}>{r.scheduledFor ? 'SCHEDULED' : 'ON-DEMAND'}</span><span className="inc-fare">{inr(r.fare)}</span></div>
          <b>{r.from.name} → {r.to.name}</b><small className="muted">{r.rider.name} · {r.km} km · you keep 100%</small>
          <div className="row2"><button className="btn ghost" disabled={busy} onClick={() => onAct(r.id, 'reject', { reason: 'Driver declined' })}>Decline</button><button className="btn" disabled={busy} onClick={() => onAct(r.id, 'accept')}>Accept</button></div></div>))}
      {(reqs ?? []).map((p) => (
        <div className="inc-card" key={p.id}><div className="inc-top"><span className={'inc-type ' + (p.now ? 'now' : 'sched')}>{p.now ? 'INSTANT REQUEST' : 'SCHEDULED REQUEST'}</span><span className="inc-fare">{p.price != null ? inr(p.price) : 'Your rate'}</span></div>
          <b>{p.from.name} → {p.to.name}</b><small className="muted">{p.name} · {p.km} km{p.now ? ' · ' + left(p.expiresAt) : ''} · {p.share === 'solo' ? 'Solo' : 'Carpool'}</small>
          <div className="row2"><button className="btn ghost" onClick={() => setReqs((x) => (x ?? []).filter((y) => y.id !== p.id))}>Pass</button><button className="btn" disabled={b2} onClick={() => accept(p)}>Accept</button></div></div>))}
      {real === 0 && <>
        <p className="muted sm-t">No requests yet. Real requests appear here as riders book or post. These cards show what they look like.</p>
        {samples.map((x) => (
          <div className="inc-card sample" key={x.k}><div className="inc-top"><span className={'inc-type ' + x.k}>{x.t.toUpperCase()}</span><span className="inc-fare">{inr(x.f)}</span></div>
            <b>{x.r}</b><small className="muted">{x.d}</small><small className="muted">{x.s}</small><span className="inc-sample">SAMPLE</span></div>))}
      </>}
    </div>)
}
