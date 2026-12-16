import { useState, useEffect } from 'react'
import { api } from './api'
import { Back, Field, Spinner, useAction } from './ui'

export function WomenSafety({ onBack }: { onBack: () => void }) {
  const [enabled, setEnabled] = useState(false)
  const [contacts, setContacts] = useState<{ name: string; phone: string }[]>([])
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ name: '', phone: '' })
  const [err, setErr] = useState(''), [busy, run] = useAction(setErr)

  useEffect(() => {
    api('/users/safety').then((r: any) => { if (r?.safety) { setEnabled(r.safety.enabled); setContacts(r.safety.contacts ?? []) } })
  }, [])

  const save = (en: boolean, ctcts: typeof contacts) => run(async () => {
    await api('/users/safety', 'POST', { enabled: en, contacts: ctcts })
  })

  const addContact = () => {
    if (!form.name.trim() || form.phone.length !== 10) return
    const next = [...contacts, { name: form.name.trim(), phone: form.phone }].slice(0, 3)
    setContacts(next); setForm({ name: '', phone: '' }); setAdding(false); save(enabled, next)
  }

  return (
    <div className="screen">
      <div className="top-bar"><button className="back" onClick={onBack}><Back /></button><b>Women Safety</b></div>
      <div className="safety-wrap">
        <div className="surge-free-banner" style={{ background: 'linear-gradient(135deg,#e91e8c,#c2185b)' }}>
          <h3>🛡️ Your safety first</h3>
          <p>Add up to 3 emergency contacts. They'll be notified instantly if you tap SOS during a ride.</p>
        </div>

        <div className="safety-toggle">
          <div><b>Women Safety Mode</b><br /><span style={{ fontSize: 13, color: 'var(--mute)' }}>Enable SOS alerts to your contacts</span></div>
          <div className={'toggle-sw' + (enabled ? ' on' : '')} onClick={() => { const n = !enabled; setEnabled(n); save(n, contacts) }} />
        </div>

        <h3 style={{ margin: '20px 0 8px', fontSize: 15, fontWeight: 700 }}>Emergency Contacts ({contacts.length}/3)</h3>
        {contacts.map((c, i) => (
          <div key={i} className="contact-card">
            <div style={{ width: 40, height: 40, borderRadius: '50%', background: 'var(--pt)', display: 'grid', placeItems: 'center', fontSize: 18 }}>👤</div>
            <div className="cc-info"><div className="cc-name">{c.name}</div><div className="cc-ph">{c.phone}</div></div>
            <button className="btn ghost" style={{ padding: '6px 12px', fontSize: 13 }} onClick={() => { const n = contacts.filter((_, j) => j !== i); setContacts(n); save(enabled, n) }}>Remove</button>
          </div>
        ))}

        {contacts.length < 3 && !adding && (
          <button className="btn big" style={{ marginTop: 12 }} onClick={() => setAdding(true)}>+ Add contact</button>
        )}

        {adding && (
          <div className="card" style={{ marginTop: 12, padding: 16 }}>
            <Field label="Name"><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Contact name" /></Field>
            <Field label="Phone"><input inputMode="numeric" maxLength={10} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, '') })} placeholder="10-digit mobile" /></Field>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button className="btn big" onClick={addContact} disabled={!form.name || form.phone.length !== 10}>{busy ? <Spinner /> : 'Save'}</button>
              <button className="btn ghost" onClick={() => setAdding(false)}>Cancel</button>
            </div>
          </div>
        )}
        {err && <p className="err">{err}</p>}
      </div>
    </div>
  )
}
