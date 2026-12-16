import { useState, useEffect } from 'react'
import { api } from './api'
import { Back } from './ui'

export function Receipt({ tripId, onBack }: { tripId: string; onBack: () => void }) {
  const [receipt, setReceipt] = useState<any>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    api(`/trips/${tripId}/receipt`).then((r: any) => { if (r?.receipt) setReceipt(r.receipt); else setErr('Could not load receipt') })
  }, [tripId])

  const printPdf = () => window.print()

  if (!receipt) return <div className="screen"><div className="top-bar"><button className="back" onClick={onBack}><Back /></button><b>Receipt</b></div><div style={{ padding: 32, textAlign: 'center' }}>{err || 'Loading...'}</div></div>

  const date = new Date(receipt.date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <div className="screen">
      <div className="top-bar"><button className="back" onClick={onBack}><Back /></button><b>Trip Receipt</b><button className="link-u" onClick={printPdf}>Print / PDF</button></div>
      <div className="receipt-wrap">
        <div className="receipt-card">
          <div className="receipt-head">
            <h2>Trip Receipt</h2>
            <div className="rh-id">#{receipt.id.slice(-8).toUpperCase()} · {date}</div>
          </div>
          <div className="receipt-body">
            <div className="receipt-row"><span>From</span><b>{receipt.from?.name ?? receipt.from ?? '—'}</b></div>
            <div className="receipt-row"><span>To</span><b>{receipt.to?.name ?? receipt.to ?? '—'}</b></div>
            {receipt.stops?.length > 0 && <div className="receipt-row"><span>Stops</span><b>{receipt.stops.length} stop{receipt.stops.length > 1 ? 's' : ''}</b></div>}
            <div className="receipt-row"><span>Distance</span><b>{receipt.distance ? (receipt.distance / 1000).toFixed(1) + ' km' : '—'}</b></div>
            <div className="receipt-row"><span>Vehicle</span><b>{receipt.vehicle?.type ?? '—'} · {receipt.vehicle?.plate ?? ''}</b></div>
            <div className="receipt-row"><span>Driver</span><b>{receipt.driver?.name ?? '—'}</b></div>
            <div className="receipt-row"><span>Rider</span><b>{receipt.rider?.name ?? '—'}</b></div>
            <div className="receipt-row"><span>Base fare</span><b>₹{receipt.fare}</b></div>
            <div className="receipt-row" style={{ color: 'var(--p)' }}><span>Platform fee</span><b>₹0</b></div>
            <div className="receipt-row"><span>Taxes</span><b>₹0</b></div>
            {receipt.cancelFee > 0 && <div className="receipt-row" style={{ color: '#ef4444' }}><span>Cancellation fee</span><b>₹{receipt.cancelFee}</b></div>}
            <div className="receipt-total">
              <div><span>Total paid</span><div className="receipt-zero">Zero commission ✓</div></div>
              <b>₹{receipt.total + (receipt.cancelFee ?? 0)}</b>
            </div>
            <div style={{ marginTop: 16, padding: '10px 14px', background: 'var(--ys)', borderRadius: 12, fontSize: 13, color: 'var(--mute)', textAlign: 'center' }}>
              Payment mode: <b style={{ color: 'var(--ink)' }}>{receipt.paymentMode ?? 'Cash'}</b>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
