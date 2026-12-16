import { useEffect, useRef, useState } from 'react'
import { api, inr } from './api'
import type { Stop } from './types'
import { Ic } from './ui'

export const speed = (intercity: boolean) => (intercity ? 48 : 22) // km/h used for ETAs; replace with routing API
export const fmtTime = (ms: number) => new Date(ms).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
export const fmtDay = (iso: string) => { const d = new Date(iso), t = new Date(), n = new Date(Date.now() + 864e5); return d.toDateString() === t.toDateString() ? 'Today' : d.toDateString() === n.toDateString() ? 'Tomorrow' : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) }
export const dur = (km: number, intercity: boolean) => { const m = Math.round((km / speed(intercity)) * 60); return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m} min` }

type Hit = { name: string; type: 'area' | 'town' | 'city'; lat: number; lng: number }
export function PlaceField({ label, value, onChange, onLocate, placeholder, compact }: { label: string; value: string; onChange: (v: string) => void; onLocate?: () => void; placeholder: string; compact?: boolean }) {
  const [open, setOpen] = useState(false), [items, setItems] = useState<Hit[]>([]), [hi, setHi] = useState(-1), box = useRef<HTMLDivElement>(null)
  const id = 'pf-' + label.replace(/\W/g, '')
  useEffect(() => { if (!open) return; const t = setTimeout(() => api('/places?q=' + encodeURIComponent(value)).then((r) => { setItems(r.places); setHi(-1) }).catch(() => {}), 120); return () => clearTimeout(t) }, [value, open])
  useEffect(() => { const h = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }; document.addEventListener('pointerdown', h); return () => document.removeEventListener('pointerdown', h) }, [])
  const pick = (h: Hit) => { onChange(h.name); setOpen(false) }
  const key = (e: React.KeyboardEvent) => { if (!open) return; if (e.key === 'ArrowDown') { e.preventDefault(); setHi((i) => Math.min(items.length - 1, i + 1)) } else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((i) => Math.max(0, i - 1)) } else if (e.key === 'Enter' && hi >= 0) { e.preventDefault(); pick(items[hi]) } else if (e.key === 'Escape') setOpen(false) }
  return (
    <div className={'field pf' + (compact ? ' compact' : '')} ref={box}>
      {!compact && <span>{label}</span>}
      <div className="pf-box"><Ic n="pin" size={18} />
        <input role="combobox" aria-expanded={open} aria-controls={id} aria-autocomplete="list" aria-label={label} value={value} placeholder={placeholder} autoComplete="off" maxLength={80}
          onChange={(e) => { onChange(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} onKeyDown={key} />
        {value && <button type="button" className="pf-clear" onClick={() => { onChange(''); setOpen(true) }} aria-label="Clear">✕</button>}
        {onLocate && <button type="button" className="icon-btn" onClick={onLocate} aria-label="Use my location"><Ic n="locate" size={20} /></button>}</div>
      {open && items.length > 0 && <ul className="pf-list" id={id} role="listbox">{items.map((h, i) => (
        <li key={h.name} role="option" aria-selected={i === hi} className={i === hi ? 'hi' : ''} onPointerDown={(e) => { e.preventDefault(); pick(h) }}>
          <span className={'pf-ic ' + h.type}><Ic n={h.type === 'area' ? 'pin' : 'city'} size={16} /></span><b>{h.name}</b><small>{h.type === 'area' ? 'Local area' : h.type === 'town' ? 'Town' : 'City'}</small></li>))}</ul>}
    </div>)
}

export type RouteInfo = { known: boolean; km: number; intercity: boolean; stops: Stop[]; from?: { name: string }; to?: { name: string } }
/** Suggests stops between two places and lets the creator choose which ones the ride passes through. */
export function StopsPicker({ from, to, departure, kind, price, value, onChange, onInfo }: { from: string; to: string; departure: string | null; kind: 'offer' | 'request'; price?: number | null; value: string[]; onChange: (v: string[]) => void; onInfo?: (i: RouteInfo | null) => void }) {
  const [info, setInfo] = useState<RouteInfo | null>(null), [loading, setLoading] = useState(false)
  useEffect(() => {
    if (from.trim().length < 2 || to.trim().length < 2) { setInfo(null); onInfo?.(null); return }
    setLoading(true)
    const t = setTimeout(() => api(`/routes/suggest?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`).then((r: RouteInfo) => { setInfo(r); onInfo?.(r); onChange(kind === 'offer' ? r.stops.map((s) => s.name) : []) }).catch(() => { setInfo(null); onInfo?.(null) }).finally(() => setLoading(false)), 400)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to])
  if (!info && !loading) return null
  if (loading && !info) return <div className="stops skel-box"><i className="skel" /><i className="skel s" /></div>
  if (!info) return null
  if (!info.known) return <div className="stops hint-box"><Ic n="pin" size={18} /><div><b>We couldn't place one of these on the map</b><small>Choose places from the suggestions so we can suggest stops and match riders along the route.</small></div></div>
  const dep = departure ? new Date(departure).getTime() : Date.now()
  const at = (km: number) => fmtTime(dep + (km / speed(info.intercity)) * 3600e3)
  const sel = new Set(value), chosen = info.stops.filter((s) => sel.has(s.name))
  const leg = (km: number) => (price ? Math.max(10, Math.round((price * (info.km - km)) / Math.max(1, info.km) / 5) * 5) : null)
  return (
    <div className="stops">
      <div className="stops-head"><div><b>{kind === 'offer' ? 'Stops on your route' : 'Stops on the way'}</b><small>{info.km} km · about {dur(info.km, info.intercity)} · {info.intercity ? 'Intercity' : 'Local'}</small></div>
        {info.stops.length > 0 && <button type="button" className="link-u" onClick={() => onChange(chosen.length === info.stops.length ? [] : info.stops.map((s) => s.name))}>{chosen.length === info.stops.length ? 'Clear' : 'Select all'}</button>}</div>
      <p className="muted sm-t">{kind === 'offer' ? 'Riders can join or leave at any stop you pick. They pay only for the distance they travel.' : 'Pick stops you will pass so drivers heading that way can find you.'}</p>
      <ol className="tl">
        <li className="end"><i className="d from" /><div><b>{info.from?.name}</b><small>{at(0)} · start</small></div></li>
        {info.stops.map((s) => (
          <li key={s.name} className={sel.has(s.name) ? 'on' : ''}>
            <label><input type="checkbox" checked={sel.has(s.name)} onChange={(e) => onChange(e.target.checked ? [...value, s.name] : value.filter((n) => n !== s.name))} /><span className="cb" aria-hidden />
              <div><b>{s.name}</b><small>{at(s.km)} · {s.km} km{kind === 'offer' && sel.has(s.name) && leg(s.km) != null ? ` · seat from here ${inr(leg(s.km))}` : ''}</small></div></label></li>))}
        {info.stops.length === 0 && <li className="none"><small className="muted">No towns on this short route. Riders can still find you by pickup and drop area.</small></li>}
        <li className="end"><i className="d to" /><div><b>{info.to?.name}</b><small>{at(info.km)} · arrive</small></div></li>
      </ol>
    </div>)
}

/** Route with times, stops collapsed behind a toggle, and the rider's own pickup/drop highlighted. */
export function Timeline({ points, depart, intercity, boardIdx, alightIdx, defaultOpen }: { points: { name: string; km: number }[]; depart: string | null; intercity: boolean; boardIdx?: number; alightIdx?: number; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen)
  const dep = depart ? new Date(depart).getTime() : null
  const t = (km: number) => (dep ? fmtTime(dep + (km / speed(intercity)) * 3600e3) : '')
  const last = points.length - 1, mid = points.slice(1, last)
  const show = points.map((p, i) => ({ ...p, i })).filter((p) => open || p.i === 0 || p.i === last || p.i === boardIdx || p.i === alightIdx)
  const hidden = points.length - show.length
  return (
    <ol className="tl small">
      {show.map((p, k) => (
        <li key={p.i} className={(p.i === 0 || p.i === last ? 'end ' : '') + (p.i === boardIdx ? 'you board ' : '') + (p.i === alightIdx ? 'you alight' : '')}>
          <i className={'d ' + (p.i === last ? 'to' : p.i === 0 ? 'from' : 'mid')} />
          <div><b>{p.name}</b><small>{[t(p.km), p.i === boardIdx ? 'your pickup' : p.i === alightIdx ? 'your drop' : ''].filter(Boolean).join(' · ')}</small></div>
          {k === 0 && mid.length > 0 && <button type="button" className="tl-toggle" onClick={() => setOpen(!open)}>{open ? 'Hide stops' : hidden > 0 ? `${hidden} more stop${hidden > 1 ? 's' : ''}` : 'All stops'}</button>}
        </li>))}
    </ol>)
}
