import { useState } from 'react'
import { api, inr } from './api'
import { useApp } from './ctx'
import RateCalc, { defaultCosts } from './RateCalc'
import type { Costs, Prefs, RateCard } from './types'
import { Back, Field, Spinner, useAction } from './ui'

const RANGE = [{ v: 'local', l: 'Local' }, { v: 'intercity', l: 'Intercity' }, { v: 'flexible', l: 'Flexible' }] as const
const MODE = [{ v: 'now', l: 'Ride now' }, { v: 'later', l: 'Ride later' }, { v: 'both', l: 'Both' }] as const

/** Driver preferences: which trips you take (range, mode, radius) and your own rate cards. Matches the rest of the app. */
export default function Preferences({ onBack }: { onBack: () => void }) {
  const { user, setUser, toast } = useApp(), dp = user.driver!, online = dp.online
  const [p, setP] = useState<Prefs>(dp.prefs), [costs, setCosts] = useState<Costs | null>(dp.costs), [busy, run] = useAction(toast)
  const reset = () => setP({ range: 'flexible', mode: 'both', radius: 25, rates: { local: { min: dp.minFare, perKm: dp.ratePerKm, waiting: 0 }, intercity: { min: Math.round(dp.ratePerKm * 0.85) * 50, perKm: Math.round(dp.ratePerKm * 0.85), waiting: 0 } } })
  const save = async (goOnline: boolean) => {
    const r = await run(async () => {
      let res = await api('/driver/preferences', 'PUT', p)
      if (costs) res = await api('/driver/profile', 'PUT', { ...res.user.driver, category: res.user.driver.category, costs })
      if (goOnline) { await api('/driver/location', 'POST', { lat: dp.lat ?? 17.4126, lng: dp.lng ?? 78.4482 }); await api('/driver/online', 'PUT', { online: true }) }
      return api('/me')
    })
    if (r) { setUser(r.user); toast(goOnline ? 'You are online. Requests will show on Home.' : 'Preferences saved'); onBack() }
  }
  const rate = (name: string, key: 'local' | 'intercity', r: RateCard) => {
    const set = (k: keyof RateCard, v: string) => setP({ ...p, rates: { ...p.rates, [key]: { ...r, [k]: v === '' ? 0 : Math.max(0, Number(v) || 0) } } })
    return <div className="card-block"><h3 className="h">{name}</h3>
      <div className="grid2"><Field label="Base fare (₹)"><input type="number" inputMode="decimal" min={0} value={r.min || ''} onChange={(e) => set('min', e.target.value)} /></Field><Field label="Per km (₹)"><input type="number" inputMode="decimal" min={0} value={r.perKm || ''} onChange={(e) => set('perKm', e.target.value)} /></Field></div>
      <Field label="Waiting charge (₹ per min)"><input type="number" inputMode="decimal" min={0} value={r.waiting || ''} onChange={(e) => set('waiting', e.target.value)} /></Field></div>
  }
  const sample = (km: number) => { const c = p.rates[km >= 50 ? 'intercity' : 'local']; return Math.max(c.min, Math.round(km * c.perKm)) }
  return (
    <div className="page narrow prefs-page">
      <div className="page-head"><button className="back" onClick={onBack}><Back /> Back</button><span className={'pill' + (online ? ' on' : '')}>{online ? 'Online' : 'Offline'}</span></div>
      <h1>Driver preferences</h1>
      <p className="sub-t">Choose the trips you take. Riders' requests and bookings that fit these show up for you.</p>

      <div className="card-block"><h3 className="h">Service range</h3>
        <div className="seg">{RANGE.map((o) => <button key={o.v} className={p.range === o.v ? 'on' : ''} onClick={() => setP({ ...p, range: o.v })}>{o.l}</button>)}</div></div>

      <div className="card-block"><h3 className="h">Booking mode</h3>
        <div className="seg">{MODE.map((o) => <button key={o.v} className={p.mode === o.v ? 'on' : ''} onClick={() => setP({ ...p, mode: o.v })}>{o.l}</button>)}</div>
        <p className="fine">Ride now: instant requests and bookings. Ride later: scheduled trips.</p></div>

      <div className="card-block"><div className="sec-row"><h3 className="h">Pickup radius</h3><span className="pill">{p.radius} km</span></div>
        <input type="range" min={1} max={100} value={p.radius} onChange={(e) => setP({ ...p, radius: +e.target.value })} aria-label="Pickup radius in km" />
        <div className="ticks"><span>1 km</span><span>10 km</span><span>50 km</span><span>100 km</span></div></div>

      <div className="card-block"><h3 className="h">Your fare</h3>
        <p className="muted sm-t">You set the fare. Riders see it before they book, and you keep every rupee.</p>
        <RateCalc type={dp.vehicleType} costs={costs ?? defaultCosts(dp.vehicleType)} onCosts={setCosts} onApply={(r) => setP({ ...p, rates: { ...p.rates, local: { ...p.rates.local, perKm: r } } })} rate={p.rates.local.perKm} /></div>
      {rate('Local rates (< 50 km)', 'local', p.rates.local)}
      {rate('Intercity rates (≥ 50 km)', 'intercity', p.rates.intercity)}
      <div className="card-block"><h3 className="h">Sample fares</h3>
        <div className="sample"><div><small>10 km local</small><b>{inr(sample(10))}</b></div><div><small>100 km</small><b>{inr(sample(100))}</b></div><div><small>250 km</small><b>{inr(sample(250))}</b></div></div></div>

      <div className="row2 pref-actions"><button className="btn ghost" onClick={reset} disabled={busy}>Reset</button><button className="btn" disabled={busy} onClick={() => save(!online)}>{busy ? <Spinner /> : online ? 'Save changes' : 'Save & go online'}</button></div>
    </div>)
}
