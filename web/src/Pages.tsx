import { useEffect, useState } from 'react'
import { api } from './api'
import { useApp } from './ctx'
import type { Lang } from './i18n'
import type { Notif } from './types'
import { Back, Empty, FeatureList, Field, Img, Spinner, VNAME, useAction, ago } from './ui'
import { DarkModeToggle, SurgeFreeBadge } from './Features'

export function Notifications({ onBack }: { onBack: () => void }) {
  const [list, setList] = useState<Notif[] | null>(null)
  useEffect(() => { api('/notifications').then((r) => { setList(r.notifications); api('/notifications/read', 'POST').catch(() => {}) }).catch(() => setList([])) }, [])
  return (
    <div className="page narrow"><div className="page-head"><button className="back" onClick={onBack}><Back /> Back</button><h1>Notifications</h1><span /></div>
      {list === null && <div className="center pad"><Spinner /></div>}
      {list?.length === 0 && <Empty title="You are all caught up" text="Ride updates, offers and replies will appear here." />}
      {list?.map((n) => <div key={n.id} className={'notif' + (n.read ? '' : ' new')}><b>{n.title}</b><span>{n.body}</span><small className="muted">{ago(n.at)}</small></div>)}
    </div>)
}

export function Profile({ setLang, onBack }: { setLang: (l: Lang) => void; onBack: () => void }) {
  const { user, setUser, lang, t, toast, mode, setMode, logout, open } = useApp()
  const [name, setName] = useState(user.name), [city, setCity] = useState(user.city), [emN, setEmN] = useState(user.emergency?.name ?? ''), [emP, setEmP] = useState(user.emergency?.phone ?? ''), [busy, run] = useAction(toast)
  const save = (p: object) => run(() => api('/me', 'PATCH', p)).then((r) => { if (r) { setUser(r.user); toast('Saved') } })
  const dp = user.driver, dirty = name !== user.name || city !== user.city || emN !== (user.emergency?.name ?? '') || emP !== (user.emergency?.phone ?? '')
  return (
    <div className="page narrow"><div className="page-head"><button className="back" onClick={onBack}><Back /> Back</button><h1>{t('profile')}</h1><span /></div>
      <div className="me-card"><span className="av lg">{user.name[0]}</span><div><b>{user.name}</b><small className="muted">+91 {user.phone}{user.email ? ' · ' + user.email : ''}</small></div></div>
      <Field label={t('yourName')}><input value={name} onChange={(e) => setName(e.target.value)} maxLength={50} /></Field>
      <Field label="City"><input value={city} onChange={(e) => setCity(e.target.value)} maxLength={40} /></Field>
      <div className="grid2"><Field label="Emergency contact"><input value={emN} onChange={(e) => setEmN(e.target.value)} maxLength={40} placeholder="Name" /></Field><Field label="Mobile"><input inputMode="numeric" maxLength={10} value={emP} onChange={(e) => setEmP(e.target.value.replace(/\D/g, ''))} /></Field></div>
      <button className="btn big" disabled={busy || !dirty || !name.trim()} onClick={() => save({ name, city, emergency: emP ? { name: emN, phone: emP } : null })}>{t('save')}</button>
      <div className="field"><span>{t('language')}</span><div className="seg"><button className={lang === 'en' ? 'on' : ''} onClick={() => { setLang('en'); save({ lang: 'en' }) }}>English</button><button className={lang === 'te' ? 'on' : ''} onClick={() => { setLang('te'); save({ lang: 'te' }) }}>తెలుగు</button></div></div>
      <div className="field"><span>{t('switchTo')}</span><div className="seg"><button className={mode === 'rider' ? 'on' : ''} onClick={() => setMode('rider')}>{t('rider')}</button><button className={mode === 'driver' ? 'on' : ''} onClick={() => setMode('driver')}>{dp ? t('driver') : t('becomeDriver')}</button></div></div>
      {dp && <div className="me-card"><Img type={dp.vehicleType} /><div><b>{[dp.brand, dp.model].filter(Boolean).join(' ') || VNAME[dp.vehicleType]} · {dp.plate}</b><small className="muted">Verification: {dp.kyc}</small></div></div>}
      {dp && <button className="btn ghost" onClick={() => open({ k: 'earn' })}>My earnings and expenses</button>}
      {dp && <button className="btn ghost" onClick={() => open({ k: 'analytics' })}>Driver analytics</button>}
      {dp && <button className="btn ghost" onClick={() => open({ k: 'pass' })}>Driver pass</button>}
      <button className="btn ghost" onClick={() => open({ k: 'wallet' })}>Wallet</button>
      <button className="btn ghost" onClick={() => open({ k: 'places' })}>Saved places</button>
      <button className="btn ghost" onClick={() => open({ k: 'referrals' })}>Referrals</button>
      <button className="btn ghost" onClick={() => open({ k: 'reviews' })}>My reviews</button>
      <button className="btn ghost" onClick={() => open({ k: 'leaderboard' })}>Leaderboard</button>
      <button className="btn ghost" onClick={() => open({ k: 'safety' })}>Women safety</button>
      <DarkModeToggle />
      <SurgeFreeBadge />
      {user.admin && <button className="btn ghost" onClick={() => open({ k: 'admin' })}>Admin panel</button>}
      <button className="btn ghost danger" onClick={logout}>{t('logout')}</button>
      <FeatureList title="How Taxiapp works" />
      <p className="fine center">Taxiapp · demo build · fares and drivers are sample data</p></div>)
}
