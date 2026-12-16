import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, inr } from './api'
import { useApp } from './ctx'
import { fmtDay, fmtTime } from './RouteUI'
import type { Trip } from './types'
import { Empty, FareBreakdown, Ic, Img, Meta, Route, Seg, Skeleton, Stars, Status, ago, useAction, vimg } from './ui'
import MapView, { type Mk } from './MapView'
import { buildRoute, posOnRoute } from '../../shared/route-geo'
import { HYD } from './places'
import { SosButton } from './HomeUI'

type Tab = 'live' | 'scheduled' | 'history'
type Join = { id: string; seats: number; price: number | null; board: string; alight: string; when: string; driver: string; driverId: string }

export default function Rides({ initial }: { initial?: string }) {
  const { mode, trip } = useApp()
  const [tab, setTab] = useState<Tab>((['live', 'scheduled', 'history'] as string[]).includes(initial ?? '') ? (initial as Tab) : 'live')
  const mine = trip && !['completed', 'cancelled'].includes(trip.status)

  if (tab === 'live' && mine) return <LiveTrip trip={trip} onTab={setTab} />
  return <TripList tab={tab} setTab={setTab} liveTrip={mine ? trip : null} />
}

function LiveTrip({ trip, onTab }: { trip: Trip; onTab: (t: Tab) => void }) {
  const { t, toast, setTrip, driverLoc, openChatWith, mode, user, goTab } = useApp()
  const [busy, run] = useAction(toast), [stars, setStars] = useState(0), [otp, setOtp] = useState('')
  const driver = mode === 'driver'
  const d = trip.driver!, r = trip.rider
  const other = driver ? r : d
  const toPickup = ['accepted', 'arrived'].includes(trip.status)
  const hasPts = trip.from.lat != null && trip.to.lat != null
  const done = ['completed', 'cancelled'].includes(trip.status)

  const approachRoute = useMemo(() => {
    if (!hasPts || !d.lat || !d.lng) return undefined
    return buildRoute(d.lat, d.lng, trip.from.lat!, trip.from.lng!)
  }, [hasPts, d.lat, d.lng, trip.from.lat, trip.from.lng])
  const tripRoute = useMemo(() => {
    if (!hasPts) return undefined
    return buildRoute(trip.from.lat!, trip.from.lng!, trip.to.lat!, trip.to.lng!)
  }, [hasPts, trip.from.lat, trip.from.lng, trip.to.lat, trip.to.lng])

  const startTime = useRef(Date.now())
  const [progress, setProgress] = useState(0)
  useEffect(() => { if (done) return; startTime.current = Date.now(); setProgress(0) }, [trip.status])
  useEffect(() => {
    if (done || trip.status === 'requested') return
    const dur = trip.status === 'started' ? 45000 : 20000
    const id = setInterval(() => setProgress(Math.min(1, (Date.now() - startTime.current) / dur)), 80)
    return () => clearInterval(id)
  }, [trip.status])

  const activeRoute = toPickup ? approachRoute : tripRoute
  const drvPos = useMemo(() => {
    if (!activeRoute || activeRoute.length < 2) {
      const loc = driverLoc ?? (d.lat != null ? { lat: d.lat, lng: d.lng! } : null)
      return loc ? { lat: loc.lat, lng: loc.lng, heading: 0 } : null
    }
    return posOnRoute(activeRoute, progress)
  }, [activeRoute, progress, driverLoc, d.lat, d.lng])

  const pos = drvPos
  const markers: Mk[] = [...(hasPts ? [{ id: 'from', kind: 'from' as const, lat: trip.from.lat!, lng: trip.from.lng! }, { id: 'to', kind: 'to' as const, lat: trip.to.lat!, lng: trip.to.lng! }] : []),
    ...(pos && !done ? [{ id: 'drv', kind: 'veh' as const, lat: pos.lat, lng: pos.lng, img: vimg(d.vehicleType + '-top'), rot: pos.heading, sel: true }] : [])]
  const fit = (!hasPts ? [pos ? [pos.lat, pos.lng] : [HYD.lat, HYD.lng]] : pos && toPickup ? [[pos.lat, pos.lng], [trip.from.lat, trip.from.lng]] : [[trip.from.lat, trip.from.lng], [trip.to.lat, trip.to.lng]]) as [number, number][]
  const act = (a: string, body?: object) => run(() => api(`/trips/${trip.id}/${a}`, 'POST', body)).then((r) => { if (r) { setTrip(r.trip); setOtp('') } })
  const nav = (p: { lat: number | null; lng: number | null }) => p.lat != null ? `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}` : '#'

  const title = driver
    ? ({ requested: 'Ride request', accepted: `Picking up ${r.name}`, arrived: `Waiting for ${r.name}`, started: t('started'), completed: t('done'), cancelled: t('cancelled') } as Record<string, string>)[trip.status]
    : ({ scheduled: 'Scheduled', requested: t('finding'), accepted: `${d.name} ${t('onTheWay')}`, arrived: `${d.name} ${t('arrived')}`, started: t('started'), completed: t('done'), cancelled: t('cancelled') } as Record<string, string>)[trip.status]

  return (
    <div className="live-page">
      <div className="live-map">
        <MapView markers={markers} center={[trip.from.lat ?? HYD.lat, trip.from.lng ?? HYD.lng]} fit={fit} route={toPickup ? approachRoute : tripRoute} padBottom={20} />
        {!done && <SosButton tripId={trip.id} pos={pos} />}
      </div>
      <div className="live-panel">
        <div className="live-head">
          <div className="live-title">{trip.status === 'requested' && <span className="spinner-sm" />}<h2>{title}</h2><span className={'pulse ' + trip.status} /></div>
          <button className="btn ghost sm" onClick={() => onTab('scheduled')}>All {driver ? 'jobs' : 'rides'}</button>
        </div>

        <div className="live-driver">
          <span className="av lg">{other ? other.name[0] : '?'}</span>
          <div className="live-who">
            <b>{other?.name}</b>
            <small>{d.model} · <em className="plate">{d.plate}</em> · {d.rating ? `★ ${d.rating}` : 'New'}</small>
          </div>
          <Img type={d.vehicleType} />
        </div>

        <div className="live-route">
          <div className="route-line"><i className="d from" />{trip.from.name}</div>
          {trip.stops && trip.stops.length > 0 && <div className="live-stops">{trip.stops.map((st: any, i: number) => <div key={i} className={'live-stop' + (st.reached ? ' reached' : '')}><Ic n="pin" size={14} />{st.name}{st.reached && ' ✓'}</div>)}</div>}
          <div className="route-line"><i className="d to" />{trip.to.name}</div>
          <small className="muted">{trip.km} km · {driver ? 'you keep 100%' : 'no commission'}</small>
        </div>

        {!driver && trip.startOtp && (
          <div className="otp-card"><small>{t('rideOtp')}</small><div>{trip.startOtp.split('').map((c, i) => <b key={i}>{c}</b>)}</div><p>{t('shareOtp')}</p></div>
        )}

        <FareBreakdown fare={trip.fare} km={trip.km} name={d.name} />

        <div className="live-actions">
          {!done && other && <button className="btn ghost sm" onClick={() => openChatWith(other.id!)}><Ic n="chat" size={15} />Chat</button>}
          {!done && other?.phone && <a className="btn ghost sm" href={`tel:${other.phone}`}><Ic n="phone" size={15} />Call</a>}
          {driver && !done && <a className="btn ghost sm" target="_blank" rel="noreferrer" href={nav(trip.status === 'started' ? trip.to : trip.from)}><Ic n="road" size={15} />Navigate</a>}
        </div>

        {/* Driver actions */}
        {driver && trip.status === 'requested' && (
          <div className="row2">
            <button className="btn ghost danger" disabled={busy} onClick={() => confirm('Decline this ride?') && act('reject', { reason: 'Driver declined' })}>Decline</button>
            <button className="btn" disabled={busy} onClick={() => act('accept')}>{trip.scheduledFor ? 'Accept booking' : 'Accept'}</button>
          </div>
        )}
        {driver && trip.status === 'accepted' && <button className="btn big" disabled={busy} onClick={() => act('arrived')}>{t('imHere')}</button>}
        {driver && trip.status === 'arrived' && (
          <>
            <p className="muted">{t('riderOtp')}</p>
            <input className="otp" inputMode="numeric" maxLength={4} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} aria-label="Ride OTP" />
            <button className="btn big" disabled={busy || otp.length !== 4} onClick={() => act('start', { otp })}>{t('startTrip')}</button>
          </>
        )}
        {driver && trip.status === 'started' && <button className="btn big" disabled={busy} onClick={() => act('complete')}>{t('completeTrip')} · {inr(trip.fare)}</button>}

        {/* Rider actions */}
        {!driver && trip.status === 'completed' && (
          <div className="rate">
            <p>{inr(trip.fare)} {t('paidDriver')}.</p>
            {trip.rating ? <Stars value={trip.rating} /> : <><h3>{t('rateDriver')}</h3><Stars value={stars} onChange={(n) => { setStars(n); act('rate', { rating: n }) }} /></>}
          </div>
        )}

        {/* Cancel */}
        {!done && trip.status !== 'started' && !driver && <button className="btn danger ghost" disabled={busy} onClick={() => confirm('Cancel this ride?') && act('cancel', { reason: 'Rider cancelled' })}>{t('cancel')}</button>}
        {driver && ['accepted', 'arrived'].includes(trip.status) && <button className="btn danger ghost" disabled={busy} onClick={() => confirm('Cancel this ride?') && act('cancel', { reason: 'Driver cancelled' })}>{t('cancel')}</button>}

        {trip.status === 'cancelled' && <p className="muted">{trip.cancelReason ?? ''}</p>}
        {done && <button className="btn big" onClick={() => { setTrip(null); goTab('home') }}>Done</button>}
      </div>
    </div>
  )
}

function TripList({ tab, setTab, liveTrip }: { tab: Tab; setTab: (t: Tab) => void; liveTrip: Trip | null }) {
  const { mode, t, goTab, toast, openChatWith, user } = useApp()
  const [trips, setTrips] = useState<Trip[] | null>(null), [counts, setCounts] = useState({ live: 0, scheduled: 0, history: 0 }), [joins, setJoins] = useState<Join[]>([]), [busy, run] = useAction(toast)
  const load = useCallback(() => {
    api(`/trips?as=${mode}&tab=${tab}`).then((r) => { setTrips(r.trips); setCounts(r.counts) }).catch(() => setTrips([]))
    if (mode === 'rider' && tab === 'scheduled') api('/responses/mine').then((r) => setJoins(r.responses)).catch(() => {}); else setJoins([])
  }, [mode, tab])
  useEffect(() => { setTrips(null); load() }, [load])
  useEffect(() => { const i = setInterval(load, 8000); return () => clearInterval(i) }, [load])
  const driver = mode === 'driver', title = driver ? t('jobs') : t('rides')
  const act = (id: string, a: string, body?: object) => run(() => api(`/trips/${id}/${a}`, 'POST', body)).then((r) => { if (r) { load(); if (a === 'begin') setTab('live') } })
  const empty = !trips?.length && !joins.length
  return (
    <div className="page wide"><h1>{title}</h1>
      <Seg value={tab} onChange={setTab} items={[{ v: 'live', label: 'Live', count: counts.live + (liveTrip ? 1 : 0) }, { v: 'scheduled', label: 'Scheduled', count: counts.scheduled + joins.length }, { v: 'history', label: 'History', count: counts.history }]} />
      {trips === null && <Skeleton n={2} />}
      {trips && empty && <Empty title={tab === 'live' ? (driver ? 'No active live job' : 'No active live ride') : tab === 'scheduled' ? 'Nothing scheduled' : 'No rides yet'}
        text={tab === 'live' ? (driver ? 'Incoming ride requests appear on your home screen when you are online.' : 'Request a ride and your booking shows up here.') : tab === 'scheduled' ? (driver ? 'Booking requests for later and accepted bookings appear here.' : 'Book a driver for later and it shows up here with its date and time.') : 'Finished rides will show up here.'}
        action={tab === 'history' ? undefined : driver ? 'Go to home' : 'Request a ride'} onAction={() => goTab(driver ? 'home' : 'request')} />}
      {joins.length > 0 && <><h3 className="h">Seat requests waiting for the driver</h3><div className="cards">{joins.map((j) => (
        <article key={j.id} className="post mcard"><div className="mc-head"><span className="av sm">{j.driver[0]}</span><div className="mc-who"><b>{j.driver}</b><small>Driver</small></div><Status s="requested" label="Awaiting driver" /></div>
          <div className="mc-body"><Route from={j.board} to={j.alight} /><div className="mc-price"><b>{inr(j.price)}</b><small>{j.seats} seat{j.seats > 1 ? 's' : ''}</small></div></div>
          <div className="metas"><Meta i="clock">{fmtDay(j.when)}, {fmtTime(new Date(j.when).getTime())}</Meta></div>
          <button className="btn ghost sm" onClick={() => openChatWith(j.driverId)}>Chat with {j.driver}</button></article>))}</div>{trips && trips.length > 0 && <h3 className="h">Bookings</h3>}</>}
      <div className="cards">{trips?.map((x) => {
        const other = driver ? x.rider : x.driver, waiting = x.status === 'requested' && !!x.scheduledFor
        return (
          <article className="post mcard" key={x.id}>
            <div className="mc-head"><Img type={x.vehicleType} /><div className="mc-who"><b>{other ? other.name : 'Ride'}</b><small>{other ? (driver ? 'Rider' : 'Driver') : ''}</small></div><Status s={x.status} label={waiting ? (driver ? 'Needs your answer' : 'Awaiting driver') : undefined} /></div>
            <div className="mc-body"><Route from={x.from.name} to={x.to.name} /><div className="mc-price"><b>{x.status === 'cancelled' ? (x.cancelFee ? `−₹${x.cancelFee} fee` : '—') : inr(x.fare)}</b>{x.rating ? <small className="gold">{'★'.repeat(x.rating)}</small> : <small>{driver ? 'you earn' : 'total · no fees'}</small>}</div></div>
            <div className="metas"><Meta i="clock">{x.scheduledFor ? `${fmtDay(x.scheduledFor)}, ${fmtTime(new Date(x.scheduledFor).getTime())}` : ago(x.createdAt)}</Meta>{x.km > 0 && <Meta i="road">{x.km} km</Meta>}</div>
            {tab === 'live' && <button className="btn" onClick={() => setTab('live')}>Open ride</button>}
            {tab === 'scheduled' && (waiting && driver ? <div className="row2"><button className="btn ghost danger sm" disabled={busy} onClick={() => act(x.id, 'reject', { reason: 'Driver declined' })}>Decline</button><button className="btn sm" disabled={busy} onClick={() => act(x.id, 'accept')}>Accept booking</button></div> :
              <div className="mc-foot">
                {other && <button className="btn ghost sm" onClick={() => openChatWith(other.id!)}>Chat</button>}
                {other?.phone && <a className="btn ghost sm" href={`tel:${other.phone}`}><Ic n="phone" size={15} />Call</a>}
                {driver && x.status === 'scheduled' && <button className="btn sm grow" disabled={busy} onClick={() => act(x.id, 'begin')}>Start journey</button>}
                <button className="btn ghost danger sm" disabled={busy} onClick={() => confirm('Cancel this booking?') && act(x.id, 'cancel', { reason: `${user.name} cancelled` })}>Cancel</button></div>)}
          </article>)
      })}</div>
    </div>)
}
