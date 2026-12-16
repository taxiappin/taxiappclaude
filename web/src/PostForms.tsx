import { useMemo, useState } from 'react'
import { api, inr } from './api'
import { useApp } from './ctx'
import { HYD } from './places'
import { PlaceField, StopsPicker, type RouteInfo } from './RouteUI'
import RouteOptions from './RouteOptions'
import { Empty, Field, Img, Ic, Seg, Spinner, Stepper, VNAME, useAction } from './ui'

const today = () => new Date().toISOString().slice(0, 10)
const nextHour = () => { const d = new Date(Date.now() + 3600e3); return String(d.getHours()).padStart(2, '0') + ':00' }
type Pt = { lat: number; lng: number } | undefined

function useRoute() {
  const [from, setFrom] = useState(''), [to, setTo] = useState(''), [fromPt, setFromPt] = useState<Pt>(), [stops, setStops] = useState<string[]>([]), [info, setInfo] = useState<RouteInfo | null>(null)
  const locate = () => navigator.geolocation ? navigator.geolocation.getCurrentPosition((p) => { const d = Math.hypot(p.coords.latitude - HYD.lat, p.coords.longitude - HYD.lng); setFrom(d < 0.5 ? 'Current location' : 'Banjara Hills'); setFromPt(d < 0.5 ? { lat: p.coords.latitude, lng: p.coords.longitude } : undefined) }, () => { setFrom('Banjara Hills'); setFromPt(undefined) }, { timeout: 4000 }) : setFrom('Banjara Hills')
  const swap = () => { setFrom(to); setTo(from); setFromPt(undefined) }
  return { from, to, fromPt, stops, info, setStops, setInfo, setFrom: (v: string) => { setFrom(v); setFromPt(undefined) }, setTo, locate, swap }
}
const Swap = ({ onClick }: { onClick: () => void }) => <button type="button" className="round sm swap" onClick={onClick} aria-label="Swap start and destination"><Ic n="swap" size={18} /></button>

function RouteBlock({ r, kind, departure, price, intercity, setIntercity }: { r: ReturnType<typeof useRoute>; kind: 'offer' | 'request'; departure: string | null; price?: number | null; intercity: boolean; setIntercity: (v: boolean) => void }) {
  const [picker, setPicker] = useState(false), [route, setRoute] = useState('')
  return (
    <>
      <Seg value={intercity ? 'i' : 'l'} onChange={(v) => setIntercity(v === 'i')} items={[{ v: 'l', label: 'Local (< 50 km)' }, { v: 'i', label: 'Intercity (> 50 km)' }]} />
      <div className="route-h"><h3 className="h">Route</h3><Swap onClick={r.swap} /></div>
      <div className="route-card">
        <PlaceField label="Start location" value={r.from} onChange={r.setFrom} onLocate={r.locate} placeholder="Start location" />
        <PlaceField label="Where are you going?" value={r.to} onChange={r.setTo} placeholder={intercity ? 'e.g. Warangal' : 'Where are you going?'} />
      </div>
      {kind === 'offer' && r.from.trim().length > 1 && r.to.trim().length > 1 && <button type="button" className="route-open" onClick={() => setPicker(true)}>
        <span className="ro-ic"><Ic n="route" size={20} /></span><div><b>Suggested routes <em>FASTEST</em></b><small>{route || 'Choose optimal route & checkpoints'}</small></div><Ic n="arrow" size={18} /></button>}
      {kind === 'request' && <StopsPicker from={r.from} to={r.to} departure={departure} kind={kind} price={price} value={r.stops} onChange={r.setStops} onInfo={(i) => { r.setInfo(i); if (i?.known) setIntercity(i.intercity) }} />}
      {picker && <RouteOptions from={r.from} to={r.to} initial={r.stops} onKnown={(_km, ic) => setIntercity(ic)} onClose={() => setPicker(false)} onChoose={(c) => { r.setStops(c.stops); setRoute(`${c.option} · ${c.stops.length} checkpoint${c.stops.length === 1 ? '' : 's'}`); setPicker(false) }} />}
    </>)
}

export function OfferRide() {
  const { toast, goTab, user, setMode } = useApp()
  const r = useRoute(), dp = user.driver
  const [intercity, setIntercity] = useState(false), [date, setDate] = useState(today()), [time, setTime] = useState(nextHour()), [seats, setSeats] = useState(dp?.vehicleType === 'bike' ? 1 : 3), [price, setPrice] = useState(''), [note, setNote] = useState(''), [share, setShare] = useState<'solo' | 'carpool'>('carpool')
  const [busy, run] = useAction(toast)
  const suggested = useMemo(() => (r.info?.known && dp ? Math.max(dp.minFare, Math.round(r.info.km * dp.ratePerKm)) : null), [r.info, dp])
  if (!dp || dp.kyc !== 'verified') return <div className="page narrow"><h1>Offer a ride</h1><Empty title="Finish driver registration" text="Add your vehicle, rate card and documents to post rides." action="Continue registration" onAction={() => setMode('driver')} /></div>
  const submit = async () => {
    const res = await run(() => api('/posts', 'POST', { kind: 'offer', from: r.from, to: r.to, fromPlace: r.fromPt, stops: r.stops, when: `${date}T${time}`, intercity, vehiclePref: dp.vehicleType, share, seats, price, note }))
    if (res) { toast('Offer published. Riders along the route can now find it.'); goTab('market', 'mine') }
  }
  return (
    <div className="page narrow"><div className="page-head"><div><h1>Offer a ride</h1><p className="sub-t">Share a trip you are making. Riders can join anywhere along it.</p></div></div>
      <RouteBlock r={r} kind="offer" departure={`${date}T${time}`} price={+price || null} intercity={intercity} setIntercity={setIntercity} />
      <h3 className="h">Departure <span className="pill warn">Scheduled ride only</span></h3>
      <div className="grid2"><input type="date" min={today()} value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" /><input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Time" /></div>
      <h3 className="h">Ride type</h3>
      <Seg value={share} onChange={(v) => setShare(v as 'solo' | 'carpool')} items={[{ v: 'carpool', label: 'Carpool (share seats)' }, { v: 'solo', label: 'Solo (private)' }]} />
      <h3 className="h">Your vehicle</h3>
      <div className="me-card"><Img type={dp.vehicleType} /><div><b>{[dp.brand, dp.model].filter(Boolean).join(' ') || VNAME[dp.vehicleType]}</b><small className="muted">{dp.plate}</small></div></div>
      <div className="seats"><b>Seats offered</b><Stepper value={seats} onChange={setSeats} label="Seats offered" /></div>
      <Field label="Price per seat for the whole route (₹)" hint={suggested ? `Suggested from your rate card: about ${inr(suggested)} for the whole vehicle. You keep 100%.` : 'You keep 100%. Riders who join part-way pay in proportion to the distance.'}>
        <input type="number" inputMode="numeric" min={0} value={price} onChange={(e) => setPrice(e.target.value)} placeholder="e.g. 220" /></Field>
      <input placeholder="Note for riders (optional)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note" />
      <div className="reg-foot"><button className="btn big" disabled={busy || !r.from.trim() || !r.to.trim() || price === ''} onClick={submit}>{busy ? <Spinner /> : 'Publish offer'}</button></div>
    </div>)
}
