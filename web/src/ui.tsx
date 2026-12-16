import { useState, type ReactNode } from 'react'
import { ApiError } from './api'
export const vimg = (key: string): string => (window as any).__VEH?.[key] ?? `/vehicles/${key}.webp`
export const Skeleton = ({ n = 3 }: { n?: number }) => <>{Array.from({ length: n }, (_, i) => <div key={i} className="post skel-card" aria-hidden><i className="skel w40" /><i className="skel" /><i className="skel s" /><i className="skel w60" /></div>)}</>
export const Spinner = () => <span className="spin" aria-label="Loading" />
export const Logo = ({ size = 34 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 23 23" aria-hidden><path fill="#ffc233" d="M23,11.47A11.48,11.48,0,1,1,11.47,0,11.48,11.48,0,0,1,23,11.47Zm-11.48-6a6,6,0,1,0,6,6A6,6,0,0,0,11.47,5.5Z"/></svg>)
export const Img = ({ type, top }: { type: string; top?: boolean }) => <img className="vimg" src={vimg(type + (top ? '-top' : ''))} alt={type} loading="lazy" />
export const VNAME: Record<string, string> = { bike: 'Bike', auto: 'Auto', car: 'Car', truck: 'Trolley' }
export function useAction(onError: (m: string) => void) {
  const [busy, setBusy] = useState(false)
  return [busy, async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true)
    try { return await fn() } catch (e) { onError(e instanceof ApiError ? e.message : 'Something went wrong'); return undefined } finally { setBusy(false) }
  }] as const
}
export const Stars = ({ value, onChange }: { value: number; onChange?: (n: number) => void }) => (
  <div className="stars" role={onChange ? 'radiogroup' : 'img'} aria-label={`${value} of 5 stars`}>
    {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" className={n <= value ? 'on' : ''} disabled={!onChange} onClick={() => onChange?.(n)} aria-label={`${n} stars`}>★</button>)}
  </div>)
export const Sheet = ({ children, tall }: { children: ReactNode; tall?: boolean }) => <div className={'sheet' + (tall ? ' tall' : '')}><i className="grab" />{children}</div>
export const Chip = ({ on, children, ...p }: { on?: boolean; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" className={'chip' + (on ? ' on' : '')} {...p}>{children}</button>
export const Field = ({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) => <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
const BAD: Record<string, string> = { scheduled: 'Scheduled', requested: 'Waiting', accepted: 'Accepted', arrived: 'Arrived', started: 'On trip', completed: 'Completed', cancelled: 'Cancelled' }
export const Status = ({ s, label }: { s: string; label?: string }) => <span className={'status ' + s}>{label ?? BAD[s] ?? s}</span>
export const ago = (ms: number) => new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
export const Eye = ({ on }: { on: boolean }) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />{on && <path d="M3 3l18 18" />}</svg>
export function PasswordInput({ value, onChange, placeholder, autoComplete = 'current-password', label }: { value: string; onChange: (v: string) => void; placeholder?: string; autoComplete?: string; label: string }) {
  const [show, setShow] = useState(false)
  return <div className="pw"><input type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoComplete={autoComplete} aria-label={label} /><button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}><Eye on={show} /></button></div>
}
export const Back = () => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
export const Empty = ({ title, text, action, onAction }: { title: string; text?: string; action?: string; onAction?: () => void }) => <div className="empty"><div className="empty-ic" aria-hidden><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3M8.5 8.5l5 5M13.5 8.5l-5 5" /></svg></div><h3>{title}</h3>{text && <p className="muted">{text}</p>}{action && <button className="btn" onClick={onAction}>{action}</button>}</div>
export const Seg = <T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { v: T; label: string; count?: number }[] }) => (
  <div className="seg" role="tablist">{items.map((i) => <button key={i.v} role="tab" aria-selected={value === i.v} className={value === i.v ? 'on' : ''} onClick={() => onChange(i.v)}>{i.label}{i.count != null && <em>{i.count}</em>}</button>)}</div>)
export const Stepper = ({ value, onChange, min = 1, max = 8, label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; label: string }) => (
  <div className="stepper" aria-label={label}><button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label="Fewer">−</button><b>{value}</b><button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label="More">+</button></div>)
const IC: Record<string, string> = {
  calendar: 'M3 6h18v15H3zM3 10h18M8 3v4M16 3v4',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z', road: 'M5 21L9 3M19 21L15 3M12 6v3M12 12v3M12 18v3', seat: 'M7 4v7a3 3 0 0 0 3 3h6M7 4h3a2 2 0 0 1 2 2v4M16 14v6M8 20h8',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.300-4.300', phone: 'M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z', direct: 'M5 12h14M13 6l6 6-6 6', zero: 'M12 3v18M16.5 7.5C15.5 6 14 5.2 12 5.2 9.5 5.2 7.5 6.5 7.5 8.4c0 4.4 9 2 9 6.2 0 1.9-2 3.2-4.5 3.2-2 0-3.700-.7-4.700-2', slider: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4', handshake: 'M2 12l4-4 5 2 5-2 4 4-5 6-3 1-3-1zM8 10l4 4', car: 'M3 15l2-6h14l2 6M3 15v4h3v-2h12v2h3v-4M3 15h18', pin: 'M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z', city: 'M4 21V8l6-3v16M10 21V10l10 3v8M3 21h18M7 11h.01M7 15h.01M14 15h.01M17 17h.01', locate: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3', check: 'M5 13l4 4L19 7', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', swap: 'M7 4v14M7 18l-3-3M7 18l3-3M17 20V6M17 6l-3 3M17 6l3 3', star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
}
export const Ic = ({ n, size = 16 }: { n: keyof typeof IC; size?: number }) => <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={IC[n]} /></svg>
export const Meta = ({ i, children }: { i: keyof typeof IC; children: ReactNode }) => <span className="meta"><Ic n={i} size={14} />{children}</span>
// from / to with a dotted timeline between the two stops
export const Route = ({ from, to }: { from: string; to: string }) => (
  <div className="rt"><i className="d from" /><span>{from}</span><i className="d to" /><span>{to}</span></div>)

export const FEATURES: { ic: keyof typeof IC; t: string; d: string }[] = [
  { ic: 'direct', t: 'Direct bookings', d: 'No broadcast requests. Riders browse nearby vehicles and book you directly.' },
  { ic: 'zero', t: 'Zero commission', d: 'No commissions or extra charges. Keep 100% of your earnings.' },
  { ic: 'slider', t: 'Set your own fare', d: "Set your rates based on your vehicle's mileage and running costs." },
  { ic: 'handshake', t: 'Direct marketplace', d: 'Connect directly with riders. No middlemen. Benefits for both drivers and customers.' },
  { ic: 'clock', t: 'Instant & scheduled rides', d: 'Accept instant local and intercity bookings or create scheduled rides and receive booking requests.' },
]
export const FeatureList = ({ title = 'Why Taxiapp' }: { title?: string }) => (
  <section className="why" aria-label={title}><h3 className="h">{title}</h3>
    {FEATURES.map((f) => <div className="why-row" key={f.t}><span className="why-ic"><Ic n={f.ic} size={20} /></span><div><b>{f.t}</b><small>{f.d}</small></div></div>)}</section>)
/** Every fare is shown like this so riders see there is nothing on top of the driver's price. */
export const FareBreakdown = ({ fare, km, name }: { fare: number; km?: number; name?: string }) => {
  const f = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN')
  return (
    <div className="fb" aria-label="Fare breakdown">
      <div><span>{name ? `${name}'s fare` : "Driver's fare"}{km ? ` · ${km} km` : ''}</span><b>{f(fare)}</b></div>
      <div className="zero"><span>Platform fee</span><b>₹0</b></div>
      <div className="zero"><span>Taxes & extra charges</span><b>₹0</b></div>
      <div className="tot"><span>You pay</span><b>{f(fare)}</b></div>
      <small>Direct booking. No commission, no surge, no hidden charges. The full fare goes to the driver.</small>
    </div>)
}
