import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, inr } from './api'
import { useApp } from './ctx'
import { PlaceField, Timeline, dur, fmtDay, fmtTime } from './RouteUI'
import type { Match, Post, Resp } from './types'
import { Empty, Field, Ic, Img, Seg, Skeleton, Spinner, Status, Stepper, VNAME, useAction } from './ui'

const POPULAR = [['Uppal', 'Warangal'], ['Hyderabad', 'Vijayawada'], ['Secunderabad', 'Karimnagar'], ['Hyderabad', 'Bengaluru'], ['Ameerpet', 'Hitech City'], ['Hyderabad', 'Nizamabad']]
const dayIso = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)
const points = (p: Post) => [{ name: p.from.name, km: 0 }, ...p.stops.map((s) => ({ name: s.name, km: s.km })), { name: p.to.name, km: p.km }]
const GROUP: Record<string, { t: string; d: string }> = { exact: { t: 'Same route', d: 'Starts and ends where you search' }, via: { t: 'On the way', d: 'Passes through your pickup and drop' }, onroute: { t: 'On your route', d: 'Riders along your trip' }, nearby: { t: 'Nearby routes', d: 'A short distance from your pickup or drop' } }

export const expiresIn = (iso?: string | null) => { if (!iso) return ''; const m = Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / 60000)); return m ? `${m} min left` : 'expired' }
const STATUS: Record<string, [string, string]> = { open: ['Open', 'requested'], booked: ['Booked', 'completed'], expired: ['Expired', 'cancelled'], closed: ['Removed', 'cancelled'] }

type Tab = 'rides' | 'requests' | 'mine'
/** One Market for everyone. Rides: drivers' offers. Requests: riders' trips that fit a driver's preferences. Mine: your own posts. */
export default function Market({ initial }: { initial?: string }) {
  const { mode, goTab, toast } = useApp(), driver = mode === 'driver'
  const home: Tab = driver ? 'requests' : 'rides'
  const [tab, setTab] = useState<Tab>(initial === 'mine' ? 'mine' : home)
  useEffect(() => { setTab(initial === 'mine' ? 'mine' : home) }, [mode, initial]) // eslint-disable-line react-hooks/exhaustive-deps
  const [from, setFrom] = useState(''), [to, setTo] = useState(''), [date, setDate] = useState(''), [ic, setIc] = useState(''), [sort, setSort] = useState('match'), [share, setShare] = useState('all')
  const [posts, setPosts] = useState<Post[] | null>(null), [counts, setCounts] = useState<Record<Tab, number>>({ rides: 0, requests: 0, mine: 0 })
  const [searching, setSearching] = useState(false), [join, setJoin] = useState<Post | null>(null), [offer, setOffer] = useState<Post | null>(null)
  const mineKind = driver ? 'offer' : 'request'
  const load = useCallback(() => {
    const qs = tab === 'rides' ? `kind=offer&scope=open&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${ic ? '&intercity=' + ic : ''}${date ? '&date=' + date : ''}&sort=${sort}&share=${share}`
      : tab === 'requests' ? `kind=request&scope=open&share=${share}` : `kind=${mineKind}&scope=mine`
    api(`/posts?${qs}`).then((r) => { setPosts(r.posts); setSearching(!!r.searching); setCounts((c) => ({ ...c, [tab]: tab === 'mine' ? r.counts.mine : r.counts.open })) }).catch(() => setPosts([]))
  }, [tab, from, to, ic, date, sort, mineKind, share])
  useEffect(() => { setPosts(null); const id = setTimeout(load, from || to ? 250 : 0); return () => clearTimeout(id) }, [load]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const i = setInterval(load, 10000); return () => clearInterval(i) }, [load])
  const groups = useMemo(() => { const g: { key: string; items: Post[] }[] = []; for (const p of posts ?? []) { const key = tab === 'rides' && searching && p.match ? p.match.type : 'all'; const last = g[g.length - 1]; if (last && last.key === key) last.items.push(p); else g.push({ key, items: [p] }) } return g }, [posts, searching, tab])
  const clear = () => { setFrom(''); setTo(''); setDate(''); setIc('') }
  const filtered = !!(from || to || date || ic)
  const title = tab === 'rides' ? 'Rides' : tab === 'requests' ? 'Requests' : driver ? 'My offers' : 'My requests'
  return (
    <div className="page wide"><div className="page-head"><div><h1>Market</h1><p className="sub-t">{tab === 'rides' ? 'Drivers publish trips they are already making. Join along the way.' : tab === 'requests' ? 'Riders who need a ride on a route you serve. Accept one, or counter with your price.' : 'Your own posts. Edit, remove and see replies.'}</p></div>
      <button className="fab" onClick={() => goTab('request')} aria-label="Request a ride">+</button></div>
      <Seg value={tab} onChange={(v) => { setTab(v); setPosts(null) }} items={[{ v: 'rides', label: 'Offers', count: counts.rides }, { v: 'requests', label: 'Requests', count: counts.requests }, { v: 'mine', label: 'Mine', count: counts.mine }]} />
      {tab === 'rides' && <section className="sbox" aria-label="Search by route">
        <div className="sbox-row"><div className="sbox-fields"><PlaceField compact label="From" value={from} onChange={setFrom} placeholder="Pickup" /><PlaceField compact label="To" value={to} onChange={setTo} placeholder="Where to?" /></div>
          <button type="button" className="round sm swap-v" onClick={() => { setFrom(to); setTo(from) }} aria-label="Swap"><Ic n="swap" size={18} /></button></div>
        <div className="chips scroll tight">
          {[['', 'Any day'], [dayIso(0), 'Today'], [dayIso(1), 'Tomorrow']].map(([v, l]) => <button key={l} className={'chip' + (date === v ? ' on' : '')} onClick={() => setDate(v)}>{l}</button>)}
          {[['', 'Local + intercity'], ['0', 'Local'], ['1', 'Intercity']].map(([v, l]) => <button key={l} className={'chip' + (ic === v && v ? ' on' : '')} onClick={() => setIc(v)}>{l}</button>)}
        </div>
        {!from && !to && <div className="pop"><small>Popular routes</small><div className="chips scroll tight">{POPULAR.map(([a, b]) => <button key={a + b} className="chip soft" onClick={() => { setFrom(a); setTo(b) }}>{a} → {b}</button>)}</div></div>}
      </section>}
      {tab !== 'mine' && <div className="chips scroll tight">{[['all', 'All'], ['carpool', 'Carpool'], ['solo', 'Solo']].map(([v, l]) => <button key={v} className={'chip' + (share === v ? ' on' : '')} onClick={() => setShare(v)}>{l}</button>)}</div>}
      {tab === 'rides' && <div className="sec-row"><h3 className="h">{searching ? `${posts?.length ?? 0} ${posts?.length === 1 ? 'ride for your route' : 'rides for your route'}` : title}</h3>
        <select value={sort} onChange={(e) => setSort(e.target.value)} className="filter" aria-label="Sort"><option value="match">Best match</option><option value="time">Soonest</option><option value="price">Cheapest</option></select></div>}
      {tab !== 'rides' && <h3 className="h">{title}</h3>}
      {posts === null && <Skeleton n={2} />}
      {posts?.length === 0 && (tab === 'rides' ? <Empty title={searching ? 'No rides on this route yet' : 'No rides posted yet'} text={searching ? `Nobody is going ${from && to ? 'from ' + from + ' to ' + to : 'that way'} yet. You can still post a request for this trip.` : 'New rides appear here as drivers publish them.'} action={filtered ? 'Clear search' : 'Request a ride'} onAction={() => (filtered ? clear() : goTab('request'))} />
        : tab === 'requests' ? (driver ? <Empty title="No requests for your routes" text="Riders post trips when no vehicle fits. Requests appear here when they match your range, booking mode and radius." /> : <Empty title="Riders see your trips here" text="Requests go only to drivers whose range, booking mode and radius fit. Your own trips show under Mine." />)
        : <Empty title={driver ? 'No offers published' : 'No requests yet'} text={driver ? 'Publish a ride you are already making. Riders along the route can join.' : 'Request a ride and drivers on your route will reply.'} action={driver ? '+ Offer a ride' : 'Request a ride'} onAction={() => goTab('request')} />)}
      {tab === 'rides' && groups.map((g) => <div key={g.key} className="group">{g.key !== 'all' && <div className="group-h"><b>{GROUP[g.key].t}</b><small>{GROUP[g.key].d}</small></div>}{g.items.map((p) => <RideCard key={p.id} p={p} onJoin={() => setJoin(p)} />)}</div>)}
      {tab === 'requests' && <div className="cards">{posts?.map((p) => <RequestCard key={p.id} p={p} onOffer={() => setOffer(p)} onAccepted={load} />)}</div>}
      {tab === 'mine' && <div className="cards">{posts?.map((p) => <MineCard key={p.id} p={p} onChange={load} />)}</div>}
      {join && <JoinSheet p={join} onClose={() => setJoin(null)} onDone={() => { setJoin(null); load() }} />}
      {offer && <OfferModal p={offer} onClose={() => setOffer(null)} onDone={() => { setOffer(null); load() }} />}
    </div>)
}


function RequestCard({ p, onOffer, onAccepted }: { p: Post; onOffer: () => void; onAccepted: () => void }) {
  const { user, toast, goTab } = useApp(), dp = user.driver, [busy, run] = useAction(toast)
  const suggested = p.km && dp ? Math.max(dp.minFare, Math.round(p.km * dp.ratePerKm)) : null
  const fare = p.price ?? suggested
  const accept = async () => { const r = await run(() => api(`/posts/${p.id}/accept`, 'POST')); if (r) { toast('Accepted. The ride is in Jobs.'); onAccepted(); goTab('rides', p.now ? undefined : 'scheduled') } }
  return (
    <article className="post mcard rc">
      <div className="rc-top"><div className="rc-when"><b>{p.now ? 'Now' : fmtDay(p.when)}</b><small>{p.now ? <span className="timer">{expiresIn(p.expiresAt)}</span> : fmtTime(new Date(p.when).getTime())}{p.km ? ` · ${dur(p.km, p.intercity)}` : ''}</small></div>
        <div className="mc-price"><b>{fare != null ? inr(fare) : 'Open'}</b><small>{p.price != null ? 'rider’s fare' : suggested ? 'your rate card' : 'name your price'}</small></div></div>
      <Timeline points={points(p)} depart={p.now ? null : p.when} intercity={p.intercity} />
      <div className="rc-owner"><span className="av sm">{p.name[0]}</span><div className="mc-who"><b>{p.name}</b><small>Rider · {p.seats} seat{p.seats > 1 ? 's' : ''}{p.vehiclePref !== 'any' ? ' · ' + VNAME[p.vehiclePref] : ''}</small></div>{p.intercity && <span className="tag">Intercity</span>}</div>
      {p.note && <p className="mc-note">“{p.note}”</p>}
      <div className="mc-foot">{p.myResponse === 'accepted' ? <span className="status completed wide">Accepted · in Jobs</span> : p.myResponse === 'pending' ? <span className="status requested wide">Your offer is with the rider</span>
        : <><button className="btn grow" disabled={busy || fare == null} onClick={accept}>Accept{fare != null ? ` · ${inr(fare)}` : ''}</button><button className="btn ghost sm" onClick={onOffer}>Counter</button></>}</div>
    </article>)
}

function OfferModal({ p, onClose, onDone }: { p: Post; onClose: () => void; onDone: () => void }) {
  const { user, toast } = useApp(), dp = user.driver
  const suggested = p.km && dp ? Math.max(dp.minFare, Math.round(p.km * dp.ratePerKm)) : ''
  const [price, setPrice] = useState(String(p.price ?? suggested)), [msg, setMsg] = useState(''), [busy, run] = useAction(toast)
  const send = async () => { const r = await run(() => api(`/posts/${p.id}/respond`, 'POST', { price, message: msg })); if (r) { toast('Offer sent to the rider. You keep 100%.'); onDone() } }
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="Offer your price"><div className="modal-card">
      <div className="page-head"><h2>Offer your price</h2><button type="button" className="x" onClick={onClose} aria-label="Close">✕</button></div>
      <p className="muted">{p.from.name} → {p.to.name} · {p.now ? 'now' : fmtDay(p.when)}</p>
      <Field label="Your price for this ride (₹)" hint={p.price != null ? `The rider suggested ₹${p.price}. You keep 100%.` : suggested ? `From your rate card: about ₹${suggested}. You keep 100%.` : 'You keep 100%.'}><input type="number" inputMode="numeric" min={0} value={price} onChange={(e) => setPrice(e.target.value)} autoFocus /></Field>
      <Field label="Message (optional)"><input maxLength={160} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="AC auto, can pick you up at 5 min" /></Field>
      <button type="button" className="btn big" disabled={busy || price === ''} onClick={send}>{busy ? <Spinner /> : 'Send offer'}</button></div></div>)
}

const Rate = ({ r }: { r: number | null }) => (r ? <span className="rate-pill"><Ic n="star" size={12} />{r}</span> : <span className="rate-pill new">New</span>)
function MatchNote({ m, driver }: { m: Match; driver: boolean }) {
  const off = Math.max(m.pickupOffKm, m.dropOffKm)
  const text = m.type === 'exact' ? (driver ? 'Rider is on your exact route' : 'Same route as your search') : m.type === 'via' ? `Pickup at ${m.board}, drop at ${m.alight}` : m.type === 'onroute' ? `Rider is ${off ? off + ' km from' : 'on'} your route` : `Pickup ${m.pickupOffKm} km off the route at ${m.board}${m.dropOffKm ? `, drop ${m.dropOffKm} km off at ${m.alight}` : ''}`
  return <div className={'mnote ' + m.type}><Ic n={m.type === 'nearby' ? 'locate' : 'check'} size={15} /><span>{text}</span>{m.legKm > 0 && !driver && <b>{m.legKm} km</b>}</div>
}
function RideCard({ p, onJoin }: { p: Post; onJoin: () => void }) {
  const driver = false, m = p.match
  const price = m?.price ?? p.price
  return (
    <article className="post mcard rc">
      <div className="rc-top"><div className="rc-when"><b>{p.now ? 'Now' : fmtDay(p.when)}</b><small>{p.now ? 'Leaving as soon as possible' : fmtTime(new Date(p.when).getTime())}{p.km ? ` · ${dur(p.km, p.intercity)}` : ''}</small></div>
        <div className="mc-price"><b>{price != null ? inr(price) : 'Ask'}</b><small>{m && m.price !== p.price ? 'your seat' : 'per seat'}</small></div></div>
      {m && <MatchNote m={m} driver={driver} />}
      <Timeline points={points(p)} depart={p.now ? null : p.when} intercity={p.intercity} boardIdx={m && p.kind === 'offer' ? m.boardIdx : undefined} alightIdx={m && p.kind === 'offer' ? m.alightIdx : undefined} />
      <div className="rc-owner"><span className="av sm">{p.name[0]}</span><span className="share-tag">{(p.share ?? 'carpool') === 'solo' ? 'SOLO' : 'CARPOOL'}</span><div className="mc-who"><b>{p.name}{p.verified && <span className="vfy" title="Verified driver"><Ic n="shield" size={13} /></span>}</b><small>{p.kind === 'offer' ? p.vehicle ?? 'Driver' : 'Rider'}</small></div>
        {p.kind === 'offer' && <Rate r={p.rating} />}{p.intercity && <span className="tag">Intercity</span>}</div>
      <div className="metas">{p.kind === 'offer' ? <span className="meta"><Ic n="seat" size={14} />{p.seatsLeft} of {p.seats} seats left</span> : <span className="meta"><Ic n="seat" size={14} />{p.seats} seat{p.seats > 1 ? 's' : ''}</span>}
        {p.km > 0 && <span className="meta"><Ic n="road" size={14} />{p.km} km</span>}{p.kind === 'request' && p.vehiclePref !== 'any' && <span className="meta"><Ic n="car" size={14} />{VNAME[p.vehiclePref]}</span>}</div>
      {p.note && <p className="mc-note">“{p.note}”</p>}
      <div className="mc-foot">
        {p.myResponse === 'pending' ? <span className="status requested wide">Requested. Waiting for a reply</span> : p.myResponse === 'accepted' ? <span className="status completed wide">Booked</span> :
          <button className="btn grow" disabled={!p.seatsLeft} onClick={onJoin}>{p.seatsLeft ? (m && (m.boardIdx > 0 || m.alightIdx < points(p).length - 1) ? `Join ${m.board} → ${m.alight}` : 'Join this ride') : 'Full'}</button>}
      </div></article>)
}

function JoinSheet({ p, onClose, onDone }: { p: Post; onClose: () => void; onDone: () => void }) {
  const { toast } = useApp(), pts = points(p), last = pts.length - 1
  const [b, setB] = useState(p.match?.boardIdx ?? 0), [a, setA] = useState(p.match?.alightIdx ?? last), [seats, setSeats] = useState(1), [q, setQ] = useState<{ price: number | null; perSeat: number | null; km: number } | null>(null), [busy, run] = useAction(toast)
  useEffect(() => { let live = true; api(`/posts/${p.id}/quote?board=${encodeURIComponent(pts[b].name)}&alight=${encodeURIComponent(pts[a].name)}&seats=${seats}`).then((r) => live && setQ(r)).catch(() => live && setQ(null)); return () => { live = false } }, [b, a, seats])
  const send = async () => { const r = await run(() => api(`/posts/${p.id}/respond`, 'POST', { seats, board: pts[b].name, alight: pts[a].name })); if (r) { toast('Request sent. You will be notified when the driver answers.'); onDone() } }
  const dep = p.now ? null : new Date(p.when).getTime(), at = (km: number) => (dep ? fmtTime(dep + (km / (p.intercity ? 48 : 22)) * 3600e3) : '')
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="Join ride"><div className="modal-card">
      <div className="page-head"><h2>Join this ride</h2><button type="button" className="x" onClick={onClose} aria-label="Close">✕</button></div>
      <p className="muted">{p.name} · {p.vehicle} · {p.now ? 'now' : fmtDay(p.when)}</p>
      <div className="stack"><Field label="Get on at"><select value={b} onChange={(e) => { const v = +e.target.value; setB(v); if (a <= v) setA(last) }}>{pts.slice(0, last).map((x, i) => <option key={x.name} value={i}>{x.name}{at(x.km) ? ` · ${at(x.km)}` : ''}</option>)}</select></Field>
        <Field label="Get off at"><select value={a} onChange={(e) => setA(+e.target.value)}>{pts.map((x, i) => (i > b ? <option key={x.name} value={i}>{x.name}{at(x.km) ? ` · ${at(x.km)}` : ''}</option> : null))}</select></Field></div>
      <div className="seats"><b>Seats</b><Stepper value={seats} onChange={setSeats} max={p.seatsLeft ?? 1} label="Seats" /></div>
      <div className="fare-card"><div><small>{q ? `${q.km} km · ${q.perSeat != null ? inr(q.perSeat) + ' per seat' : ''}` : 'Calculating…'}</small><b>{q?.price != null ? inr(q.price) : '—'}</b></div><div><span>You pay the driver directly. No commission.</span></div></div>
      <button type="button" className="btn big" disabled={busy || !p.seatsLeft} onClick={send}>{busy ? <Spinner /> : 'Send join request'}</button></div></div>)
}

/** Your own post: a driver's offer or a rider's request, each in its ticket layout. */
function MineCard({ p, onChange }: { p: Post; onChange: () => void }) {
  return p.kind === 'offer' ? <OfferTicket p={p} onChange={onChange} /> : <RequestTicket p={p} onChange={onChange} />
}

function EditModal({ p, onClose, onDone }: { p: Post; onClose: () => void; onDone: () => void }) {
  const { toast } = useApp(), [busy, run] = useAction(toast), isReq = p.kind === 'request'
  const [date, setDate] = useState(p.when.slice(0, 10)), [time, setTime] = useState(p.when.slice(11, 16)), [touched, setTouched] = useState(false)
  const [seats, setSeats] = useState(p.seats), [price, setPrice] = useState(p.price == null ? '' : String(p.price)), [note, setNote] = useState(p.note ?? '')
  const save = () => run(() => api(`/posts/${p.id}`, 'PATCH', { ...(!p.now || touched ? { when: `${date}T${time}` } : {}), seats, price, note })).then((r) => { if (r) { toast('Saved'); onDone() } })
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="Edit post"><div className="modal-card">
      <div className="page-head"><h2>Edit {isReq ? 'request' : 'offer'}</h2><button type="button" className="x" onClick={onClose} aria-label="Close">✕</button></div>
      <div className="grid2"><Field label="Date"><input type="date" value={date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => { setDate(e.target.value); setTouched(true) }} /></Field><Field label="Time"><input type="time" value={time} onChange={(e) => { setTime(e.target.value); setTouched(true) }} /></Field></div>
      {p.now && !touched && <p className="fine">Still asking for a ride now. Change the date or time to schedule it instead.</p>}
      {!isReq && <div className="seats"><b>Seats offered</b><Stepper value={seats} onChange={setSeats} min={Math.max(1, p.seats - (p.seatsLeft ?? 0))} label="Seats offered" /></div>}
      {isReq && <div className="seats"><b>Seats needed</b><Stepper value={seats} onChange={setSeats} label="Seats needed" /></div>}
      <Field label={isReq ? 'Your fare idea (₹, optional)' : 'Price per seat (₹)'} hint={isReq ? 'Drivers accept it or offer their own price.' : undefined}><input type="number" inputMode="numeric" min={0} value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
      <Field label="Note"><input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <button type="button" className="btn big" disabled={busy} onClick={save}>{busy ? <Spinner /> : 'Save changes'}</button></div></div>)
}
export { Img }

/** Start and drop with times, plus the leg's duration, km and the checkpoints it passes through. Same layout for offers and requests. */
function TkRoute({ p }: { p: Post }) {
  const spd = p.intercity ? 48 : 22
  const base = p.now ? Date.now() : new Date(p.when).getTime()
  const mins = Math.max(1, Math.round((p.km / spd) * 60))
  const via = p.stops.map((x) => x.name)
  return (
    <div className="tkm-route">
      <div className="tkm-row"><b className="tkm-t">{fmtTime(base)}</b><i className="d from" /><span className="tkm-place">{p.from.name}</span></div>
      <div className="tkm-mid"><small>{mins}m</small><span className="tkm-kmv"><span className="tkm-km">{p.km} km</span>{via.length > 0 && <span className="tkm-via" title={via.join(', ')}>Via {via.join(', ')}</span>}</span></div>
      <div className="tkm-row"><b className="tkm-t">{fmtTime(base + (p.km / spd) * 3600e3)}</b><i className="d to" /><span className="tkm-place">{p.to.name}</span></div>
    </div>)
}

/** A driver's published offer, in the minimal ticket layout, with the rider requests listed underneath. */
function OfferTicket({ p, onChange }: { p: Post; onChange: () => void }) {
  const { toast, goTab } = useApp()
  const [rs, setRs] = useState<Resp[] | null>(null), [edit, setEdit] = useState(false), [busy, run] = useAction(toast)
  const load = () => api(`/posts/${p.id}/responses`).then((r) => setRs(r.responses)).catch(() => setRs([]))
  useEffect(() => { load() }, [p.id, p.responses]) // eslint-disable-line react-hooks/exhaustive-deps
  const answer = async (r: Resp, a: 'accept' | 'decline') => { const x = await run(() => api(`/responses/${r.id}/${a}`, 'POST')); if (x) { toast(a === 'accept' ? 'Seats booked. See it under Jobs.' : 'Declined'); onChange(); load(); if (a === 'accept') goTab('rides', p.now ? undefined : 'scheduled') } }
  const remove = () => { if (confirm('Remove this offer?')) run(() => api(`/posts/${p.id}`, 'DELETE')).then((r) => r && onChange()) }
  const booked = p.seats - (p.seatsLeft ?? p.seats), closed = p.status !== 'open', pending = (rs ?? []).filter((r) => r.status === 'pending')
  return (
    <div className="ticket-wrap">
      <article className="tkm">
        <div className="tkm-top"><span className="tkm-date"><Ic n="calendar" size={16} />{fmtDay(p.when)}</span><span className="tkm-id">OFFER ID: #{p.id.slice(-6).toUpperCase()}</span></div>
        <div className="tkm-main">
          <TkRoute p={p} />
          <div className="tkm-side"><small>APPROX</small><b>{p.price != null ? inr(p.price) : '—'}</b>
            {!closed && <div className="tkm-acts"><button className="tkm-edit" onClick={() => setEdit(true)}><Ic n="edit" size={14} />EDIT</button><button className="tkm-del" disabled={busy} onClick={remove} aria-label="Remove offer"><Ic n="trash" size={16} /></button></div>}</div>
        </div>
        <div className="tkm-who"><span className="tkm-av">You</span><span className="tkm-sep" /><span className="tkm-tag">MY OFFER</span><span className="tkm-chips"><span className="tkm-chip"><Ic n="clock" size={13} />{p.now ? 'RIDE NOW' : 'RIDE LATER'}</span><span className="tkm-chip">{p.intercity ? 'INTERCITY' : 'LOCAL'} • CARPOOL</span></span></div>
        <div className="tkm-status">
          <div className="tkm-sh"><small>BOOKING STATUS</small><span className={'tkm-pill ' + (closed ? 'done' : 'wait')}><i />{closed ? `STATUS: ${(p.status || '').toUpperCase()}` : 'STATUS: WAITING'}</span></div>
          <div className="tkm-bar"><span>{closed ? 'This offer is closed.' : booked > 0 ? `${booked} seat${booked > 1 ? 's' : ''} booked so far.` : 'Waiting for riders to book seats.'}</span><span className="tkm-seats">{closed ? 0 : p.seatsLeft} Seats Available</span></div>
        </div>
      </article>
      <section className="tk-req" aria-label="Rider requests">
        <div className="tk-req-h"><h3 className="h">Rider requests</h3><span className="pill">{pending.length}</span></div>
        {rs === null && <Spinner />}
        {rs?.length === 0 && <p className="muted tk-none">No rider has asked to join yet. Riders on your route will see this offer.</p>}
        {rs?.map((r) => <ReplyRow key={r.id} r={r} closed={closed} busy={busy} onAnswer={answer} />)}
      </section>
      {edit && <EditModal p={p} onClose={() => setEdit(false)} onDone={() => { setEdit(false); onChange() }} />}
    </div>)
}

/** A rider's own request, same ticket layout. Driver offers are listed underneath. */
function RequestTicket({ p, onChange }: { p: Post; onChange: () => void }) {
  const { toast, goTab } = useApp()
  const [rs, setRs] = useState<Resp[] | null>(null), [edit, setEdit] = useState(false), [busy, run] = useAction(toast)
  const load = () => api(`/posts/${p.id}/responses`).then((r) => setRs(r.responses)).catch(() => setRs([]))
  useEffect(() => { load() }, [p.id, p.responses]) // eslint-disable-line react-hooks/exhaustive-deps
  const answer = async (r: Resp, a: 'accept' | 'decline') => { const x = await run(() => api(`/responses/${r.id}/${a}`, 'POST')); if (x) { toast(a === 'accept' ? 'Booked. See it under Rides.' : 'Declined'); onChange(); load(); if (a === 'accept') goTab('rides', p.now ? undefined : 'scheduled') } }
  const remove = () => { if (confirm('Remove this request?')) run(() => api(`/posts/${p.id}`, 'DELETE')).then((r) => r && onChange()) }
  const open = p.status === 'open', pending = (rs ?? []).filter((r) => r.status === 'pending')
  const st: Record<string, string> = { open: 'OPEN', booked: 'BOOKED', expired: 'EXPIRED', closed: 'REMOVED' }
  return (
    <div className="ticket-wrap">
      <article className="tkm">
        <div className="tkm-top"><span className="tkm-date"><Ic n="calendar" size={16} />{p.now ? 'Now' : fmtDay(p.when)}</span><span className="tkm-id">REQUEST ID: #{p.id.slice(-6).toUpperCase()}</span></div>
        <div className="tkm-main">
          <TkRoute p={p} />
          <div className="tkm-side"><small>{p.price != null ? 'YOUR FARE IDEA' : 'FARE'}</small><b>{p.price != null ? inr(p.price) : 'Open'}</b>
            {open && <div className="tkm-acts"><button className="tkm-edit" onClick={() => setEdit(true)}><Ic n="edit" size={14} />EDIT</button><button className="tkm-del" disabled={busy} onClick={remove} aria-label="Remove request"><Ic n="trash" size={16} /></button></div>}
            {p.status === 'expired' && <button className="tkm-edit" onClick={() => goTab('request')}>POST AGAIN</button>}</div>
        </div>
        <div className="tkm-who"><span className="tkm-av">You</span><span className="tkm-sep" /><span className="tkm-tag">MY REQUEST</span><span className="tkm-chips"><span className="tkm-chip"><Ic n="clock" size={13} />{p.now ? 'RIDE NOW' : 'RIDE LATER'}</span><span className="tkm-chip">{p.intercity ? 'INTERCITY' : 'LOCAL'} • {p.seats} SEAT{p.seats > 1 ? 'S' : ''}</span></span></div>
        <div className="tkm-status">
          <div className="tkm-sh"><small>REQUEST STATUS</small><span className={'tkm-pill ' + (open ? 'wait' : 'done')}><i />{'STATUS: ' + (st[p.status] ?? 'OPEN')}</span></div>
          <div className="tkm-bar"><span>{p.status === 'expired' ? 'No driver took this in time.' : p.status === 'booked' ? 'A driver is booked for this trip.' : pending.length ? `${pending.length} driver offer${pending.length > 1 ? 's' : ''} to review.` : p.now && p.expiresAt ? <span className="timer">{expiresIn(p.expiresAt)} to get offers</span> : 'Waiting for drivers to offer a price.'}</span><span className="tkm-seats">{p.now ? 'Instant' : 'Scheduled'}</span></div>
        </div>
      </article>
      <section className="tk-req" aria-label="Driver offers">
        <div className="tk-req-h"><h3 className="h">Driver offers</h3><span className="pill">{pending.length}</span></div>
        {rs === null && <Spinner />}
        {rs?.length === 0 && <p className="muted tk-none">{open ? 'Matching drivers will reply with their price.' : 'No driver offers.'}</p>}
        {rs?.map((r) => <ReplyRow key={r.id} r={r} closed={!open} busy={busy} onAnswer={answer} accept="Accept & book" />)}
      </section>
      {edit && <EditModal p={p} onClose={() => setEdit(false)} onDone={() => { setEdit(false); onChange() }} />}
    </div>)
}

function ReplyRow({ r, closed, busy, onAnswer, accept = 'Accept' }: { r: Resp; closed: boolean; busy: boolean; onAnswer: (r: Resp, a: 'accept' | 'decline') => void; accept?: string }) {
  return (
    <div className="tk-r">
      <span className="av sm">{(r.name ?? '?')[0]}</span>
      <div className="tk-r-who"><b>{r.name}</b><small>{r.board && r.alight ? `${r.board} → ${r.alight}${r.legKm ? ' · ' + r.legKm + ' km' : ''}` : r.vehicle ?? ''}{r.seats > 1 ? ` · ${r.seats} seats` : ''}{r.message ? ` · “${r.message}”` : ''}</small></div>
      <b className="tk-r-price">{r.price != null ? inr(r.price) : '—'}</b>
      {r.status === 'pending' && !closed ? <div className="tk-r-act"><button className="btn ghost sm" disabled={busy} onClick={() => onAnswer(r, 'decline')}>Decline</button><button className="btn sm" disabled={busy} onClick={() => onAnswer(r, 'accept')}>{accept}</button></div>
        : <Status s={r.status === 'accepted' ? 'completed' : 'cancelled'} label={r.status === 'accepted' ? 'Booked' : r.status === 'declined' ? 'Declined' : 'Pending'} />}
    </div>)
}
