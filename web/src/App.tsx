import { useCallback, useEffect, useRef, useState } from 'react'
import { api, getToken, setToken, store } from './api'
import { AppCtx, mk, type Config, type Overlay, type Tab } from './ctx'
import type { Trip, User } from './types'
import type { Lang } from './i18n'
import { Logo, Spinner } from './ui'
import { RailActions } from './TopBar'
import Auth, { type Start } from './Auth'
import Landing from './Landing'
import Rider from './Rider'
import { DriverHome, Earnings } from './Driver'
import Market from './Market'
import { OfferRide } from './PostForms'
import { RiderRequest } from './PostRequest'
import Rides from './Rides'
import { ChatList, ChatView } from './Chat'
import { Notifications, Profile } from './Pages'
import Preferences from './Preferences'
import { Ticker } from './HomeUI'
import { Wallet, DailyPass, Referrals, Reviews, Leaderboard, Analytics, SavedPlaces, WomenSafety, AdminPanel, DarkModeToggle, Receipt } from './Features'
import { OfflineBanner } from './OfflineBanner'

const ICON: Record<string, string> = {
  home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z', market: 'M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20a6 6 0 0 1 12 0M14 14a6 6 0 0 1 8 6',
  request: 'M12 5v14M5 12h14', rides: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z', chat: 'M21 12a8 8 0 0 1-11.8 7L4 20l1.1-4.2A8 8 0 1 1 21 12z',
}

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [boot, setBoot] = useState(!!getToken())
  // first visit from a browser lands on the marketing page; the installed app goes straight to login
  const [view, setView] = useState<'landing' | 'auth'>(() => (getToken() || store.getItem('tx_seen') || window.matchMedia('(display-mode: standalone)').matches ? 'auth' : 'landing'))
  const [start, setStart] = useState<Start>()
  const [config, setConfig] = useState<Config | null>(null)
  const [lang, setLang] = useState<Lang>((store.getItem('tx_lang') as Lang) || 'en')
  const [trip, setTripState] = useState<Trip | null>(null)
  const tripRef = useRef<Trip | null>(null), dismissed = useRef(new Set<string>())
  tripRef.current = trip
  // a finished trip the user closed must stay closed, even if a late server update arrives
  const setTrip = useCallback((t: Trip | null) => {
    const cur = tripRef.current
    if (t && (t.status === 'scheduled' || (t.status === 'requested' && t.scheduledFor))) return // a booking for later is not the live ride
    if (t === null && cur && ['completed', 'cancelled'].includes(cur.status)) dismissed.current.add(cur.id)
    if (t && dismissed.current.has(t.id) && ['completed', 'cancelled'].includes(t.status)) return
    setTripState(t)
  }, [])
  const [driverLoc, setDriverLoc] = useState<{ lat: number; lng: number } | null>(null)
  const [mode, setModeState] = useState<'rider' | 'driver'>((store.getItem('tx_mode') as any) || 'rider')
  const [tab, setTab] = useState<Tab>('home'), [sub, setSub] = useState<string | undefined>()
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [msg, setMsg] = useState(''), [offline, setOffline] = useState(!navigator.onLine), [promoOpen, setPromoOpen] = useState(true)
  const [badges, setBadges] = useState({ chats: 0, notifs: 0 })
  const tm = useRef<number>()
  const toast = useCallback((m: string) => { setMsg(m); clearTimeout(tm.current); tm.current = window.setTimeout(() => setMsg(''), 4200) }, [])
  const logout = useCallback(() => { setToken(null); setUser(null); setTripState(null); setOverlay(null); setTab('home'); setBadges({ chats: 0, notifs: 0 }) }, [])
  const changeLang = (l: Lang) => { setLang(l); store.setItem('tx_lang', l); document.documentElement.lang = l }
  const setMode = (m: 'rider' | 'driver') => { setModeState(m); store.setItem('tx_mode', m); setTab('home'); setOverlay(null) }
  const goTab = useCallback((t: Tab, s?: string) => { setTab(t); setSub(s); setOverlay(null) }, [])
  const refreshBadges = useCallback(() => {
    if (!getToken()) return
    Promise.all([api('/chats'), api('/notifications')]).then(([c, n]) => setBadges({ chats: c.unread, notifs: n.unread })).catch(() => {})
  }, [])
  const openChatWith = useCallback(async (userId: string | null) => {
    try { const r = await api('/chats/open', 'POST', userId ? { userId } : { support: true }); setOverlay({ k: 'chat', id: r.chat.id }) } catch (e: any) { toast(e.message) }
  }, [toast])

  useEffect(() => { api('/config').then(setConfig).catch(() => {}) }, [])
  useEffect(() => {
    const out = () => logout(); window.addEventListener('tx-logout', out)
    const on = () => setOffline(false), off = () => setOffline(true)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    return () => { window.removeEventListener('tx-logout', out); window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [logout])
  useEffect(() => { if (getToken()) api('/me').then((r) => { setUser(r.user); if (r.user.lang) changeLang(r.user.lang) }).catch(() => {}).finally(() => setBoot(false)); else setBoot(false) }, [])

  // realtime: trip updates, live driver location, chat and notifications
  const uid = user?.id
  useEffect(() => {
    if (!uid) return
    let ws: WebSocket | undefined, retry = 0, closed = false, timer: number
    const sync = () => { api('/trips/active').then((r) => { if (r.trip) setTrip(r.trip); else if (!tripRef.current || !['completed', 'cancelled'].includes(tripRef.current.status)) setTripState(null) }).catch(() => {}); refreshBadges() }
    const open = () => {
      ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?token=${getToken()}`)
      ws.onopen = () => { retry = 0; sync() }
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data)
        if (m.type === 'trip') { setTrip(m.trip); if (['completed', 'cancelled'].includes(m.trip.status)) setDriverLoc(null); refreshBadges() }
        if (m.type === 'loc') setDriverLoc({ lat: m.lat, lng: m.lng })
        if (m.type === 'msg') { window.dispatchEvent(new CustomEvent('tx-msg', { detail: m })); refreshBadges() }
        if (m.type === 'notif') refreshBadges()
      }
      ws.onclose = () => { if (!closed) timer = window.setTimeout(open, Math.min(15000, 1000 * 2 ** retry++)) }
    }
    open(); const vis = () => document.visibilityState === 'visible' && sync(); document.addEventListener('visibilitychange', vis)
    const poll = setInterval(refreshBadges, 20000)
    return () => { closed = true; clearTimeout(timer); clearInterval(poll); ws?.close(); document.removeEventListener('visibilitychange', vis) }
  }, [uid, setTrip, refreshBadges])

  if (boot) return <div className="boot"><Logo size={64} /><Spinner /></div>
  if (!user && view === 'landing') return <Landing onOpen={(to) => { store.setItem('tx_seen', '1'); setStart(to === 'login' ? { view: 'login' } : { view: 'signup', role: to === 'signup-driver' ? 'driver' : 'rider' }); setView('auth') }} />
  if (!user) return <Auth start={start} onLanding={() => setView('landing')} lang={lang} setLang={changeLang} config={config} onDone={(u, role) => { setUser(u); if (u.lang) changeLang(u.lang); if (role === 'driver') setMode('driver') }} />
  const t = mk(lang), m = mode
  const tabs: { k: Tab; label: string }[] = [{ k: 'home', label: t('home') }, { k: 'market', label: t('market') }, { k: 'request', label: m === 'driver' ? t('offer') : 'Request' }, { k: 'rides', label: m === 'driver' ? t('jobs') : t('rides') }, { k: 'chat', label: t('chat') }]
  const live = trip && !['completed', 'cancelled'].includes(trip.status)
  return (
    <>
    <OfflineBanner />
    <AppCtx.Provider value={{ user, setUser, lang, t, trip, setTrip, driverLoc, toast, mode: m, setMode, logout, goTab, open: setOverlay, openChatWith, unreadChats: badges.chats, unreadNotifs: badges.notifs, refreshBadges }}>
      <div className="app" data-tab={tab} data-overlay={overlay?.k ?? ''}>
        <div className="banners">
          {offline && <div className="banner dark">You are offline. Trying to reconnect…</div>}
          <Ticker />
        </div>
        <main className={tab === 'home' || (tab === 'rides' && live) ? 'full' : ''}>
          {tab === 'home' && (m === 'driver' ? <DriverHome /> : <Rider />)}
          {tab === 'market' && <Market key={m + (sub ?? '')} initial={sub} />}
          {tab === 'request' && (m === 'driver' ? <OfferRide /> : <RiderRequest />)}
          {tab === 'rides' && <Rides key={m + (sub ?? '')} initial={sub} />}
          {tab === 'chat' && <ChatList />}
        </main>
        <nav className="tabs" aria-label="Main">
          <div className="rail-brand"><Logo size={36} /><b>taxiapp</b></div>
          {tabs.map(({ k, label }) => <button key={k} className={(tab === k ? 'on ' : '') + (k === 'request' ? 'plus' : '')} onClick={() => goTab(k)} aria-current={tab === k}>
            <svg viewBox="0 0 24 24" aria-hidden><path d={ICON[k]} /></svg>{label}
            {k === 'rides' && live && <i className="dot" />}{k === 'chat' && badges.chats > 0 && <i className="count">{badges.chats > 9 ? '9+' : badges.chats}</i>}</button>)}
          <RailActions />
        </nav>
        {overlay && <div className={'overlay ' + overlay.k}>
          {overlay.k === 'chat' && <ChatView id={overlay.id} onBack={() => { setOverlay(null); refreshBadges() }} />}
          {overlay.k === 'notifs' && <Notifications onBack={() => { setOverlay(null); refreshBadges() }} />}
          {overlay.k === 'earn' && <Earnings onBack={() => setOverlay(null)} />}
          {overlay.k === 'profile' && <Profile setLang={changeLang} onBack={() => setOverlay(null)} />}
          {overlay.k === 'prefs' && <Preferences onBack={() => setOverlay(null)} />}
          {overlay.k === 'wallet' && <Wallet onBack={() => setOverlay(null)} />}
          {overlay.k === 'pass' && <DailyPass onBack={() => setOverlay(null)} />}
          {overlay.k === 'referrals' && <Referrals onBack={() => setOverlay(null)} />}
          {overlay.k === 'reviews' && <Reviews userId={user.id} onBack={() => setOverlay(null)} />}
          {overlay.k === 'leaderboard' && <Leaderboard onBack={() => setOverlay(null)} />}
          {overlay.k === 'analytics' && <Analytics onBack={() => setOverlay(null)} />}
          {overlay.k === 'places' && <SavedPlaces onBack={() => setOverlay(null)} />}
          {overlay.k === 'safety' && <WomenSafety onBack={() => setOverlay(null)} />}
          {overlay.k === 'admin' && <AdminPanel onBack={() => setOverlay(null)} />}
          {overlay.k === 'receipt' && overlay.id && <Receipt tripId={overlay.id} onBack={() => setOverlay(null)} />}
        </div>}
        {msg && <div className="toast" role="status">{msg}</div>}
      </div>
    </AppCtx.Provider>
    </>)
}
