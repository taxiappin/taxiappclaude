import { useEffect, useMemo, useState } from 'react'
import { api } from './api'
import MapView, { type Mk } from './MapView'
import { dur } from './RouteUI'
import { Back, Ic, Spinner } from './ui'

type Opt = { id: string; name: string; km: number; minutes: number; stops: { name: string; lat: number; lng: number; km: number }[] }
type CP = { name: string; lat: number; lng: number; km: number }
export type RouteChoice = { stops: string[]; option: string }

/** Full-screen route picker for drivers: suggested routes on a map, checkpoints to tick, then "Choose route". */
export default function RouteOptions({ from, to, initial, onClose, onChoose, onKnown }: { from: string; to: string; initial: string[]; onClose: () => void; onChoose: (c: RouteChoice) => void; onKnown?: (km: number, intercity: boolean) => void }) {
  const [data, setData] = useState<{ from: any; to: any; km: number; intercity: boolean; checkpoints: CP[]; options: Opt[] } | null>(null)
  const [opt, setOpt] = useState('direct'), [picked, setPicked] = useState<string[]>(initial)
  useEffect(() => { api(`/routes/options?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`).then((r) => { if (r.known) { setData(r); onKnown?.(r.km, r.intercity); const o = r.options[0]; setOpt(o.id); setPicked(o.stops.map((s: any) => s.name)) } }).catch(() => {}) }, [from, to])
  const chooseOpt = (o: Opt) => { setOpt(o.id); setPicked(o.stops.map((s) => s.name)) }
  const cps = useMemo(() => (data ? data.checkpoints : []), [data])
  const chosen = cps.filter((c) => picked.includes(c.name))
  const route: [number, number][] = data ? [[data.from.lat, data.from.lng], ...chosen.map((c) => [c.lat, c.lng] as [number, number]), [data.to.lat, data.to.lng]] : []
  const markers: Mk[] = data ? [{ id: 'a', kind: 'from', lat: data.from.lat, lng: data.from.lng, label: 'Pickup' }, { id: 'b', kind: 'to', lat: data.to.lat, lng: data.to.lng }, ...chosen.map((c) => ({ id: 'c' + c.name, kind: 'me' as const, lat: c.lat, lng: c.lng }))] : []
  const o = data?.options.find((x) => x.id === opt)
  const km = o ? o.km : data?.km ?? 0
  const toggle = (n: string) => setPicked((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n]))
  return (
    <div className="route-screen" role="dialog" aria-modal="true" aria-label="Suggested routes">
      <div className="rs-map"><MapView markers={markers} route={route.length > 1 ? route : undefined} center={data ? [data.from.lat, data.from.lng] : [17.4126, 78.4482]} fit={data ? [[data.from.lat, data.from.lng], [data.to.lat, data.to.lng]] : undefined} padBottom={300} padTop={60} locateBottom={320} />
        <button className="round rs-back" onClick={onClose} aria-label="Back"><Back /></button>
        <span className="rs-pill">Suggested routes</span></div>
      <div className="rs-sheet">
        {!data ? <div className="center pad"><Spinner /></div> : <>
          <div className="rs-stats"><div><small>Duration</small><b>{dur(km, data.intercity).replace(' min', ' min')}</b></div><div><small>Distance</small><b>{km} km</b></div><div><small>Checkpoints</small><b>{picked.length} active</b></div></div>
          <h3 className="h">Select route option</h3>
          <div className="rs-opts" role="radiogroup">{data.options.map((x) => (
            <button key={x.id} role="radio" aria-checked={opt === x.id} className={'rs-opt' + (opt === x.id ? ' on' : '')} onClick={() => chooseOpt(x)}>
              <b>{opt === x.id && <Ic n="check" size={14} />} {x.name}</b><small>{x.km} km · {x.minutes} min</small></button>))}</div>
          <div className="sec-row"><h3 className="h">Route & checkpoints</h3></div>
          <ol className="rs-list">
            <li><i className="d from" /><div><b>{data.from.name}</b><small>Pickup</small></div><span>0 km</span></li>
            {cps.map((c) => { const on = picked.includes(c.name); return (
              <li key={c.name} className={'cp' + (on ? ' on' : '')}><button className="cp-btn" onClick={() => toggle(c.name)} aria-pressed={on}><span className="cp-box">{on && <Ic n="check" size={13} />}</span><div><b>{c.name}</b><small>{on ? 'Riders can join or leave here' : 'Not on this route'}</small></div><span>{c.km} km</span></button></li>) })}
            <li><i className="d to" /><div><b>{data.to.name}</b><small>Drop</small></div><span>{km} km</span></li>
          </ol>
          <div className="rs-foot"><button className="btn ghost" onClick={onClose}>Close</button><button className="btn" onClick={() => onChoose({ stops: picked, option: o?.name ?? 'Custom' })}>Choose route <Ic n="arrow" size={16} /></button></div>
        </>}
      </div>
    </div>)
}
