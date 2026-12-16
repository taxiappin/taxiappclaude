import { useState } from 'react'
import { api, inr } from './api'
import { useApp } from './ctx'
import { PlaceField } from './RouteUI'
import { Back, Field, Ic, Img, Seg, Spinner, Stepper, VNAME, useAction } from './ui'

const today = () => new Date().toISOString().slice(0, 10)
type Pt = { lat: number; lng: number } | undefined
/** "Can't find a vehicle? Post your trip." Only drivers whose range, booking mode and radius fit will see it. */
export default function PostRequest({ from, to, fromPt, now: now0, date: date0, time: time0, pref: pref0, intercity, suggested, onBack }: { from: string; to: string; fromPt: Pt; now: boolean; date: string; time: string; pref: string; intercity: boolean; suggested: number | null; onBack?: () => void }) {
  const { toast, goTab } = useApp(), [busy, run] = useAction(toast)
  const [f, setF] = useState(from), [dest, setDest] = useState(to), [now, setNow] = useState(now0), [date, setDate] = useState(date0 || today()), [time, setTime] = useState(time0)
  const [pref, setPref] = useState(pref0), [share, setShare] = useState<'solo' | 'carpool'>('solo'), [seats, setSeats] = useState(1), [price, setPrice] = useState(''), [note, setNote] = useState(''), [ic, setIc] = useState(intercity)
  const submit = async () => {
    const r = await run(() => api('/posts', 'POST', { kind: 'request', from: f, to: dest, fromPlace: f === from ? fromPt : undefined, now, when: `${date}T${time}`, vehiclePref: pref, share, seats, price: price === '' ? undefined : price, note, intercity: ic }))
    if (r) { toast(now ? 'Request posted. Matching drivers have 15 minutes to reply.' : 'Request posted. Drivers who take scheduled rides can reply.'); goTab('market', 'mine') }
  }
  return (
    <div className="page narrow post-req">
      {onBack && <div className="page-head"><button className="back" onClick={onBack}><Back /> Back</button></div>}
      <div><h1>Post your trip</h1><p className="sub-t">Drivers whose range, booking mode and pickup radius fit see it. They reply with their own price, and you choose.</p></div>
      <Seg value={ic ? 'i' : 'l'} onChange={(v) => setIc(v === 'i')} items={[{ v: 'l', label: 'Local (< 50 km)' }, { v: 'i', label: 'Intercity (> 50 km)' }]} />
      <div className="route-card"><PlaceField label="Pickup" value={f} onChange={setF} placeholder="Pickup location" /><PlaceField label="Where to?" value={dest} onChange={setDest} placeholder="Destination" /></div>
      <h3 className="h">When</h3>
      <Seg value={now ? 'n' : 'l'} onChange={(v) => setNow(v === 'n')} items={[{ v: 'n', label: 'Now (15 min)' }, { v: 'l', label: 'Schedule' }]} />
      {!now && <div className="grid2"><input type="date" min={today()} value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" /><input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Time" /></div>}
      <h3 className="h">Ride type</h3>
      <Seg value={share} onChange={(v) => setShare(v as 'solo' | 'carpool')} items={[{ v: 'solo', label: 'Solo (only me)' }, { v: 'carpool', label: 'Carpool (share seats)' }]} />
      <h3 className="h">Vehicle</h3>
      <div className="vopts five">{['any', 'bike', 'auto', 'car', 'truck'].map((v) => <button key={v} type="button" className={'vopt' + (pref === v ? ' on' : '')} onClick={() => setPref(v)}>{v === 'any' ? <span className="any">✦</span> : <Img type={v} />}<b>{v === 'any' ? 'Any' : VNAME[v]}</b></button>)}</div>
      <div className="seats"><b>Seats needed</b><Stepper value={seats} onChange={setSeats} label="Seats needed" /></div>
      <Field label="Your fare idea (₹, optional)" hint={suggested ? `Drivers on your route usually ask about ${inr(suggested)}. Leave it empty to get their price.` : 'Leave it empty to get drivers’ own prices. You keep the choice.'}><input type="number" inputMode="numeric" min={0} value={price} onChange={(e) => setPrice(e.target.value)} placeholder="e.g. 250" /></Field>
      <input placeholder="Note for drivers (optional)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note" />
      <p className="fine"><Ic n="zero" size={13} /> No commission. Instant requests expire after 15 minutes.</p>
      <div className="reg-foot"><button className="btn big" disabled={busy || !f.trim() || !dest.trim()} onClick={submit}>{busy ? <Spinner /> : now ? 'Post request now' : 'Post scheduled request'}</button></div>
    </div>)
}

/** Rider's Request tab: post a trip straight to the Market. Drivers whose range, booking mode and radius fit see it and accept. */
export function RiderRequest() {
  const d = new Date(Date.now() + 3600e3)
  return <PostRequest from="" to="" fromPt={undefined} now date={today()} time={String(d.getHours()).padStart(2, '0') + ':00'} pref="any" intercity={false} suggested={null} />
}
