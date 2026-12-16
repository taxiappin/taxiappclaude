import { useEffect, useState } from 'react'
import { api } from './api'
import { useApp } from './ctx'
import { GEO } from '../../shared/places'
import { Ic, Spinner, useAction, vimg } from './ui'

export const useWide = (q = '(min-width:700px)') => {
  const [m, setM] = useState(() => window.matchMedia(q).matches)
  useEffect(() => { const mq = window.matchMedia(q), h = () => setM(mq.matches); mq.addEventListener('change', h); return () => mq.removeEventListener('change', h) }, [q])
  return m
}
const hav = (a: number, b: number, c: number, d: number) => { const r = (x: number) => (x * Math.PI) / 180, x = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)) }
/** Demo reverse geocoding: the nearest known area, e.g. "Ameerpet, Hyderabad". Replace with a geocoding API. */
export const addressOf = (lat: number, lng: number) => { const n = GEO.filter((g) => g.t === 'area').map((g) => ({ g, d: hav(lat, lng, g.lat, g.lng) })).sort((a, b) => a.d - b.d)[0]; return n ? `${n.d < 0.8 ? '' : 'Near '}${n.g.name}, Hyderabad` : 'Hyderabad' }

/** Scrolling notice bar, as in the product's app. */
export function Ticker() {
  const { mode } = useApp(), [open, setOpen] = useState(true)
  if (!open) return null
  const msg = mode === 'driver'
    ? ['DRIVER NOTICE: Keep 100% of every fare. No commission, no extra charges.', 'Set your own rates from your mileage and running costs.', 'Accept instant and scheduled bookings, local and intercity.']
    : ['RIDER FLASH: Book any nearby vehicle directly. No surge, no commission, no extra charges.', 'Schedule a ride for later or go intercity.', 'Join a shared ride along the route and pay only for your part.']
  const text = msg.join('   ·   ')
  return (
    <div className="ticker" role="status"><div className="ticker-track" aria-label={text}><span aria-hidden>{text}</span><span aria-hidden>{text}</span></div><button onClick={() => setOpen(false)} aria-label="Hide notices">✕</button></div>)
}

type LocProps = { address: string; onClear?: () => void; onLocate: () => void; search?: { text: string; onOpen: () => void; onSwap?: () => void; onClearTo?: () => void }; dest?: string }
/** Location card under the header: current address, locate, and (for riders) the search bar. */
export function LocCard({ address, onClear, onLocate, search, dest }: LocProps) {
  return (
    <div className={'loc-card' + (search ? ' two' : '')}>
      <div className="loc-row"><span className="loc-pin"><i className="d from" /></span><b className="loc-text">{address}</b>{onClear && <button className="loc-x" onClick={onClear} aria-label="Reset location">✕</button>}<span className="loc-sep" /><button className="loc-btn" onClick={onLocate} aria-label="Use my location"><Ic n="locate" size={22} /></button></div>
      {search && <div className="loc-row sr"><span className="loc-pin"><i className="d to" /></span>
        <button className={'loc-search' + (dest ? ' has' : '')} onClick={search.onOpen}>{dest ?? search.text}</button>
        {dest && search.onClearTo ? <button className="loc-x" onClick={search.onClearTo} aria-label="Clear destination">✕</button> : <Ic n="search" size={20} />}
        <span className="loc-sep" /><button className="loc-btn" onClick={search.onSwap} aria-label="Swap" disabled={!search.onSwap}><Ic n="swap" size={20} /></button></div>}
    </div>)
}

const RIDER_SLIDES = [
  { t: 'Book direct. Pay fair.', d: 'Pick a nearby vehicle and book that driver. No bidding, no surge.', v: 'auto', c: 'a' },
  { t: 'Zero commission', d: 'The whole fare goes to the driver. No extra charges, ever.', v: 'car', c: 'b' },
  { t: 'Go anywhere', d: 'Instant local rides, scheduled trips and intercity journeys.', v: 'bike', c: 'c' },
]
const DRIVER_SLIDES = [
  { t: 'Keep 100% of your fare', d: 'No commission and no extra charges on any ride.', v: 'auto', c: 'a' },
  { t: 'Set your own fare', d: "Price per km from your vehicle's mileage and running costs.", v: 'car', c: 'b' },
  { t: 'Instant and scheduled', d: 'Accept bookings now or publish rides and get seat requests.', v: 'truck', c: 'c' },
]
/** Rotating promo banner with a smooth cross-fade. */
export function Banner({ driver }: { driver?: boolean }) {
  const slides = driver ? DRIVER_SLIDES : RIDER_SLIDES, [i, setI] = useState(0)
  useEffect(() => { if (window.matchMedia('(prefers-reduced-motion:reduce)').matches) return; const t = setInterval(() => setI((x) => (x + 1) % slides.length), 4800); return () => clearInterval(t) }, [slides.length])
  return (
    <div className="banner-card" aria-roledescription="carousel">
      {slides.map((s, k) => <div key={s.t} className={`bslide ${s.c}${k === i ? ' on' : ''}`} aria-hidden={k !== i}><div><b>{s.t}</b><span>{s.d}</span></div><img src={vimg(s.v)} alt="" /></div>)}
      <div className="bdots">{slides.map((s, k) => <button key={s.t} className={k === i ? 'on' : ''} onClick={() => setI(k)} aria-label={`Slide ${k + 1}`} />)}</div>
    </div>)
}

/** SOS: alerts the emergency contact and the other party. 112 is always one tap away. */
export function SosButton({ tripId, pos }: { tripId?: string; pos?: { lat: number; lng: number } | null }) {
  const { toast, user, open } = useApp(), [show, setShow] = useState(false), [res, setRes] = useState<any>(null), [busy, run] = useAction(toast)
  const send = async () => { const r = await run(() => api('/sos', 'POST', { tripId, lat: pos?.lat, lng: pos?.lng })); if (r) setRes(r) }
  return (
    <>
      <button className="sos-fab" onClick={() => { setShow(true); setRes(null) }} aria-label="SOS emergency">SOS</button>
      {show && <div className="modal" role="dialog" aria-modal="true" aria-label="SOS"><div className="modal-card sos-card">
        <div className="page-head"><h2>{res ? 'Alert sent' : 'Need help?'}</h2><button type="button" className="x" onClick={() => setShow(false)} aria-label="Close">✕</button></div>
        {!res ? <>
          <p className="muted">We will alert {user.emergency ? <b>{user.emergency.name || user.emergency.phone}</b> : 'your emergency contact'} with your location{tripId ? ' and let the other person on this ride know' : ''}.</p>
          {!user.emergency && <p className="hint-line">You have not added an emergency contact yet. <button className="link-u" onClick={() => { setShow(false); open({ k: 'profile' }) }}>Add one in Profile</button></p>}
          <button type="button" className="btn big danger-solid" disabled={busy} onClick={send}>{busy ? <Spinner /> : 'Send SOS alert'}</button>
        </> : <>
          <p className="ok">{res.notifiedContact ? `Alert sent to ${res.contact?.name || 'your emergency contact'}.` : 'Alert recorded.'}{!res.contact && ' Add an emergency contact in Profile so they are alerted next time.'}</p>
        </>}
        <a className="btn big ghost" href="tel:112"><Ic n="phone" size={18} />Call 112 (emergency)</a>
      </div></div>}
    </>)
}
