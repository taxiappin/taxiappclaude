import { useState, useEffect } from 'react'
import { api } from './api'
import { Back, Spinner, useAction } from './ui'

export function Referral({ onBack }: { onBack: () => void }) {
  const [code, setCode] = useState('')
  const [input, setInput] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState(''), [busy, run] = useAction(setErr)

  useEffect(() => {
    api('/referral/generate', 'POST').then((r: any) => { if (r?.code) setCode(r.code) })
  }, [])

  const apply = () => run(async () => {
    const r = await api('/referral/apply', 'POST', { code: input.trim().toUpperCase() })
    if (r?.reward) { setMsg(`₹${r.reward} added to your wallet!`); setInput('') }
  })

  const copy = () => { navigator.clipboard?.writeText(code); setMsg('Code copied!'); setTimeout(() => setMsg(''), 2000) }

  return (
    <div className="screen">
      <div className="top-bar"><button className="back" onClick={onBack}><Back /></button><b>Refer & Earn</b></div>
      <div className="referral-wrap">
        <div className="ref-code-box">
          <div className="rc-label">Your referral code</div>
          <div className="rc-code">{code || '...'}</div>
          <div className="rc-sub">Share with friends. Both get ₹50 wallet credit.</div>
          <button className="btn" style={{ marginTop: 16, background: '#fff', color: 'var(--p)', border: 'none' }} onClick={copy}>📋 Copy code</button>
        </div>

        <div className="card" style={{ padding: 16, marginTop: 8 }}>
          <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>Have a referral code?</h3>
          <div style={{ display: 'flex', gap: 8 }}>
            <input value={input} onChange={(e) => setInput(e.target.value.toUpperCase())} placeholder="Enter code" style={{ flex: 1 }} maxLength={12} />
            <button className="btn" disabled={!input.trim() || busy} onClick={apply}>{busy ? <Spinner /> : 'Apply'}</button>
          </div>
          {msg && <p style={{ color: 'var(--p)', fontWeight: 700, marginTop: 8 }}>{msg}</p>}
          {err && <p className="err">{err}</p>}
        </div>

        <div style={{ marginTop: 20, padding: 16, background: 'var(--ys)', borderRadius: 16 }}>
          <h4 style={{ margin: '0 0 8px', fontSize: 14, fontWeight: 700 }}>How it works</h4>
          {['Share your code with a friend', 'They sign up and enter your code', 'Both of you get ₹50 in your wallet', 'No limit — refer as many as you want'].map((s, i) => (
            <div key={i} style={{ display: 'flex', gap: 10, marginBottom: 8, fontSize: 14 }}>
              <span style={{ width: 24, height: 24, borderRadius: '50%', background: 'var(--p)', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 800, flexShrink: 0 }}>{i + 1}</span>
              <span>{s}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
