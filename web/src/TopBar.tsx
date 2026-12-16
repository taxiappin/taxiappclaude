import { useApp } from './ctx'
import { Logo } from './ui'
export default function TopBar({ flow }: { flow?: boolean }) {
  const { mode, setMode, user, open, unreadNotifs } = useApp()
  return (
    <header className={'topbar' + (flow ? ' flow' : '')}>
      <div className="tb-brand"><Logo size={34} /><div><b>TAXIAPP</b><small>{mode === 'driver' ? 'DRIVER' : 'RIDER'}</small></div></div>
      <div className="tb-actions">
        <button className="round" onClick={() => open({ k: 'notifs' })} aria-label="Notifications"><svg viewBox="0 0 24 24" aria-hidden><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" />{unreadNotifs > 0 && <circle cx="18" cy="5" r="3.5" className="pdot" />}</svg></button>
        <button className="round" onClick={() => setMode(mode === 'driver' ? 'rider' : 'driver')} aria-label={mode === 'driver' ? 'Switch to rider' : user.driver ? 'Switch to driver' : 'Become a driver'}><svg viewBox="0 0 24 24" aria-hidden><path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" /></svg></button>
        <button className="round avatar" onClick={() => open({ k: 'profile' })} aria-label="Profile">{user.name[0]?.toUpperCase()}</button>
      </div>
    </header>)
}

// Notifications, role switch and profile live in the side rail on tablet and desktop (hidden on phones, where the top bar has them).
export function RailActions() {
  const { mode, setMode, user, open, unreadNotifs } = useApp()
  return (
    <div className="rail-actions">
      <button onClick={() => open({ k: 'notifs' })}><svg viewBox="0 0 24 24" aria-hidden><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" /></svg><span>Notifications</span>{unreadNotifs > 0 && <i className="count">{unreadNotifs}</i>}</button>
      <button onClick={() => setMode(mode === 'driver' ? 'rider' : 'driver')}><svg viewBox="0 0 24 24" aria-hidden><path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" /></svg><span>{mode === 'driver' ? 'Switch to rider' : user.driver ? 'Switch to driver' : 'Become a driver'}</span></button>
      <button onClick={() => open({ k: 'profile' })}><span className="av xs">{user.name[0]?.toUpperCase()}</span><span>{user.name.split(' ')[0]}</span></button>
    </div>)
}
