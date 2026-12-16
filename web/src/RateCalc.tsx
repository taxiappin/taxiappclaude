import { useState } from 'react'
import { inr } from './api'
import type { Costs, VType } from './types'
import { Field, Ic } from './ui'

// Typical starting points per vehicle: km per litre/kg/unit, fuel price per litre/kg/unit, other running cost per km (tyres, servicing, insurance).
const DEFAULTS: Record<VType, Costs> = {
  bike: { mileage: 45, fuelPrice: 105, otherPerKm: 1, margin: 40 }, auto: { mileage: 25, fuelPrice: 95, otherPerKm: 2, margin: 40 },
  car: { mileage: 16, fuelPrice: 105, otherPerKm: 3, margin: 40 }, truck: { mileage: 12, fuelPrice: 95, otherPerKm: 5, margin: 40 },
}
export const defaultCosts = (t: VType): Costs => DEFAULTS[t]
export const calcRate = (c: Costs) => { const cost = c.fuelPrice / Math.max(1, c.mileage) + c.otherPerKm; return { fuel: c.fuelPrice / Math.max(1, c.mileage), cost, rate: Math.max(3, Math.min(60, Math.ceil(cost * (1 + c.margin / 100)))) } }

/** Works out a per-km rate from the vehicle's mileage and running costs, so the driver sets a fare that covers costs and leaves a margin. */
export default function RateCalc({ type, costs, onCosts, onApply, rate }: { type: VType; costs: Costs | null; onCosts: (c: Costs) => void; onApply: (rate: number) => void; rate: number }) {
  const [open, setOpen] = useState(!!costs)
  const c = costs ?? DEFAULTS[type], r = calcRate(c), set = (p: Partial<Costs>) => onCosts({ ...c, ...p })
  const num = (v: string) => (v === '' ? 0 : Math.max(0, Number(v) || 0))
  return (
    <div className="calc">
      <button type="button" className="calc-h" onClick={() => setOpen(!open)} aria-expanded={open}><span className="why-ic"><Ic n="slider" size={18} /></span><div><b>Fare calculator</b><small>Work out your rate from mileage and running costs</small></div><span aria-hidden>{open ? '▴' : '▾'}</span></button>
      {open && <div className="calc-b">
        <div className="grid2"><Field label="Mileage (km per litre / kg)"><input type="number" inputMode="decimal" min={1} value={c.mileage || ''} onChange={(e) => set({ mileage: num(e.target.value) })} /></Field>
          <Field label="Fuel price (₹ per litre / kg)"><input type="number" inputMode="decimal" min={0} value={c.fuelPrice || ''} onChange={(e) => set({ fuelPrice: num(e.target.value) })} /></Field></div>
        <Field label="Other running cost per km (₹)" hint="Servicing, tyres, insurance, EMI share"><input type="number" inputMode="decimal" min={0} value={c.otherPerKm || ''} onChange={(e) => set({ otherPerKm: num(e.target.value) })} /></Field>
        <Field label={`Profit margin: ${c.margin}%`}><input type="range" min={0} max={150} step={5} value={c.margin} onChange={(e) => set({ margin: +e.target.value })} /></Field>
        <div className="calc-r">
          <div><small>Fuel</small><b>{inr(Math.round(r.fuel * 10) / 10)}/km</b></div><div><small>Running</small><b>{inr(c.otherPerKm)}/km</b></div>
          <div><small>Your cost</small><b>{inr(Math.round(r.cost * 10) / 10)}/km</b></div><div className="hl"><small>Suggested rate</small><b>{inr(r.rate)}/km</b></div></div>
        <p className="fine">At ₹{r.rate}/km a 20 km ride earns about {inr(Math.round(20 * r.rate))} and costs you about {inr(Math.round(20 * r.cost))}. Profit {inr(Math.round(20 * (r.rate - r.cost)))}.</p>
        <button type="button" className="btn sm" disabled={r.rate === rate} onClick={() => onApply(r.rate)}>{r.rate === rate ? 'Rate already applied' : `Use ₹${r.rate}/km as my rate`}</button>
      </div>}
    </div>)
}
