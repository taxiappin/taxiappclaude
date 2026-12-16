import { useEffect, useMemo, useState } from 'react'
import { api, inr } from './api'
import { useApp } from './ctx'
import MapView, { type Mk } from './MapView'
import { HYD, PLACES } from './places'
import type { NearDriver, Place, QuoteOption, VType } from './types'
import TopBar from './TopBar'
import { Banner, LocCard, addressOf } from './HomeUI'
import { vimg, Ic, Img, Sheet, Spinner, VNAME, useAction } from './ui'
import { buildRoute } from '../../shared/route-geo'

const rot = (id: string) => (id.split('').reduce((a, c) => a + c.charCodeAt(0), 0) * 37) % 360
const FROM_DEFAULT: Place = { name: 'Banjara Hills, Hyderabad', ...HYD }

export default function Rider() {
  return <Book />
}

function Book() {
  const { t, toast, setTrip, goTab } = useApp()
  const [from, setFrom] = useState<Place>(FROM_DEFAULT)
  const [to, setTo] = useState<Place | null>(null)
  const [q, setQ] = useState(''), [picking, setPicking] = useState(false)
  const [quote, setQuote] = useState<{ km: number; options: QuoteOption[] } | null>(null)
  const [type, setType] = useState<VType | null>(null)
  const [drivers, setDrivers] = useState<NearDriver[]>([])
  const [pick, setPick] = useState<string | null>(null)
  const [busy, run] = useAction(toast)

  useEffect(() => { // use real GPS only when the rider is actually in the demo city
    navigator.geolocation?.getCurrentPosition((p) => {
      const d = Math.hypot(p.coords.latitude - HYD.lat, p.coords.longitude - HYD.lng)
      if (d < 0.5) setFrom({ name: 'Current location', lat: p.coords.latitude, lng: p.coords.longitude })
    }, () => {}, { timeout: 4000 })
  }, [])
  useEffect(() => { // keep the fare quote fresh for the chosen route
    if (!to) { setQuote(null); setType(null); return }
    let live = true
    const load = () => api(`/quote?fromLat=${from.lat}&fromLng=${from.lng}&toLat=${to.lat}&toLng=${to.lng}`).then((r) => { if (live) { setQuote(r); setType((c) => c ?? r.options.filter((o: QuoteOption) => o.count).sort((a: QuoteOption, b: QuoteOption) => (a.from ?? 0) - (b.from ?? 0))[0]?.type ?? null) } }).catch(() => {})
    load(); const i = setInterval(load, 8000); return () => { live = false; clearInterval(i) }
  }, [from, to])
  useEffect(() => {
    let live = true
    const load = () => api(`/drivers/nearby?lat=${from.lat}&lng=${from.lng}${type ? '&type=' + type : ''}${quote ? '&km=' + quote.km : ''}`).then((r) => live && setDrivers(r.drivers)).catch(() => {})
    load(); const i = setInterval(load, 4000); return () => { live = false; clearInterval(i) }
  }, [from, type, quote?.km])
  useEffect(() => { if (pick && !drivers.find((d) => d.id === pick)) setPick(null) }, [drivers, pick])

  const sel = drivers.find((d) => d.id === pick) ?? (to ? drivers.slice().sort((a, b) => (a.fare ?? 0) - (b.fare ?? 0))[0] : undefined)
  const [hits, setHits] = useState<Place[]>([])
  useEffect(() => { // any place, local or intercity
    if (!q.trim()) { setHits([]); return }
    const id = setTimeout(() => api('/places?q=' + encodeURIComponent(q)).then((r) => setHits(r.places.map((p: any) => ({ name: p.name, lat: p.lat, lng: p.lng })))).catch(() => {}), 150); return () => clearTimeout(id)
  }, [q])
  const places = useMemo(() => (q.trim() ? hits : PLACES.filter((p) => p.name !== from.name).slice(0, 6)).filter((p) => p.name !== from.name), [q, hits, from])
  const markers: Mk[] = [{ id: 'from', kind: 'from', lat: from.lat, lng: from.lng },
    ...(to ? [{ id: 'to', kind: 'to' as const, lat: to.lat, lng: to.lng }] : []),
    ...drivers.map((d) => ({ id: d.id, kind: 'veh' as const, lat: d.lat, lng: d.lng, img: vimg(d.vehicleType + '-top'), rot: d.heading ?? 0, sel: sel?.id === d.id, onClick: () => { setPick(d.id); setSearching(false) } }))]
  const fit = to ? ([[from.lat, from.lng], [to.lat, to.lng]] as [number, number][]) : [[from.lat, from.lng]] as [number, number][]

  const book = async () => {
    if (!sel || !to) return
    const r = await run(() => api('/trips', 'POST', { driverId: sel.id, from, to })); if (r) { setTrip(r.trip); goTab('rides', 'live') }
  }
  const [searching, setSearching] = useState(false)
  const showSearch = !to && searching
  const tapped = !to && !searching ? drivers.find((d) => d.id === pick) : undefined
  const eta = (d: NearDriver) => Math.max(2, Math.round((d.distKm / 22) * 60))
  const gps = () => navigator.geolocation?.getCurrentPosition((p) => { const d = Math.hypot(p.coords.latitude - HYD.lat, p.coords.longitude - HYD.lng); setFrom(d < 0.5 ? { name: 'Current location', lat: p.coords.latitude, lng: p.coords.longitude } : FROM_DEFAULT) }, () => setFrom(FROM_DEFAULT), { timeout: 4000 })
  const choose = (p: Place) => { setTo(p); setQ(''); setSearching(false) }
  return (
    <div className={'home' + (to || showSearch ? ' focus' : '')}>
      <div className="home-top">
        <TopBar flow />
        <LocCard address={from.name === 'Current location' ? addressOf(from.lat, from.lng) : from.name} onClear={from !== FROM_DEFAULT ? () => setFrom(FROM_DEFAULT) : undefined} onLocate={gps}
          search={{ text: 'Search instant rides and trips', onOpen: () => setSearching(true), onSwap: to ? () => { const f = from; setFrom({ ...to }); setTo({ ...f }) } : undefined, onClearTo: to ? () => { setTo(null); setPick(null) } : undefined }} dest={to?.name} />
        <div className="banner-wrap"><Banner /></div>
      </div>
      <div className="map-wrap">
        <MapView markers={markers.map((m) => (m.id === 'from' ? { ...m, label: 'You are here' } : m))} center={[from.lat, from.lng]} fit={fit} route={to ? buildRoute(from.lat, from.lng, to.lat, to.lng) : undefined} padBottom={to ? 300 : 20}
          onTap={picking ? (lat, lng) => { setTo({ name: `Pinned location (${lat.toFixed(3)}, ${lng.toFixed(3)})`, lat, lng }); setPicking(false) } : undefined} />
        {picking && <div className="hint">Tap the map to set your destination</div>}
      </div>
      {showSearch && (
        <Sheet tall>
          <div className="route-box"><i className="d from" /><span>{from.name}</span>{searching && <button className="x sm" onClick={() => setSearching(false)} aria-label="Close search">✕</button>}</div>
          <div className="search"><i className="d to" /><input placeholder={t('where')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('where')} autoFocus={searching} /></div>
          <div className="places">
            {places.map((p) => <button key={p.name} onClick={() => choose(p)}><svg viewBox="0 0 24 24"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>{p.name}</button>)}
            {!places.length && <p className="muted">No match. Try “{t('pickOnMap')}”.</p>}
          </div>
          <div className="row2"><button className="btn ghost sm" onClick={() => { setPicking(true); setSearching(false) }}>{t('pickOnMap')}</button><button className="btn ghost sm" onClick={() => goTab('request')}>Schedule for later</button></div>
          <p className="fine center">Direct booking · No commission · No extra charges</p>
        </Sheet>)}
      {tapped && (
        <Sheet>
          <div className="od-head"><span className="od-badge">ON-DEMAND</span><button className="x" onClick={() => setPick(null)} aria-label="Close">✕</button></div>
          <div className="od-card"><Img type={tapped.vehicleType} /><div className="od-who"><b>{tapped.name}</b><small>{tapped.model} · {tapped.plate}</small><small>{tapped.rating ? `★ ${tapped.rating}` : 'New driver'} · {tapped.distKm} km away · about {eta(tapped)} min</small></div></div>
          <div className="od-rate"><div><small>Driver's rate</small><b>₹{tapped.ratePerKm}/km</b></div><div><small>Minimum</small><b>₹{tapped.minFare}</b></div></div>
          <button className="btn big" onClick={() => setSearching(true)}>Where to? Set destination</button>
          <p className="fine center">You will see the exact fare before you book. No commission, no extra charges.</p>
        </Sheet>)}
      {to && (
        <Sheet tall>
          <div className="trip-head">
            <div><div className="route-line"><i className="d from" />{from.name}</div><div className="route-line"><i className="d to" />{to.name}</div></div>
            <button className="x" onClick={() => { setTo(null); setPick(null) }} aria-label="Change destination">✕</button>
          </div>
          <h3 className="h">{t('rideOptions')} <small>{quote ? `${quote.km} km` : ''}</small></h3>
          <div className="vopts" role="radiogroup">
            {(quote?.options ?? []).map((o) => (
              <button key={o.type} role="radio" aria-checked={type === o.type} className={'vopt' + (type === o.type ? ' on' : '')} disabled={!o.count} onClick={() => { setType(o.type); setPick(null) }}>
                <Img type={o.type} /><b>{VNAME[o.type]}</b>
                <span>{o.count ? `${t('from')} ${inr(o.from)}` : t('noDrivers')}</span>
                <small>{o.count ? `${o.etaMin} ${t('min')} · ${o.count}` : '—'}</small>
              </button>))}
            {!quote && <div className="center"><Spinner /></div>}
          </div>
          <div className="dlist">
            {drivers.map((d) => (
              <button key={d.id} className={'drv' + (sel?.id === d.id ? ' on' : '')} onClick={() => setPick(d.id)}>
                <span className="av">{d.name[0]}</span>
                <span className="who"><b>{d.name}</b><small>{d.model} · {d.distKm} km away · {d.rating ? `★ ${d.rating}` : 'New'}</small></span>
                <span className="price"><b>{inr(d.fare)}</b><small>₹{d.ratePerKm}/km</small></span>
              </button>))}
            {type && !drivers.length && <p className="muted center">{t('noDrivers')}</p>}
          </div>
          {drivers && !drivers.length && type && <div className="post-cta"><b>No vehicle free right now</b><small>Request this ride in the Market. Drivers whose range, mode and radius fit can accept it.</small><button className="btn" onClick={() => goTab('request')}>Request it in the Market</button></div>}
          <button className="btn big" disabled={!sel || busy} onClick={book}>{busy ? <Spinner /> : sel ? `Book ${sel.name} · ${inr(sel.fare)}` : 'Choose a vehicle'}</button>
          <p className="fine center">Direct booking · No commission · No extra charges</p>
        </Sheet>)}
    </div>)
}

