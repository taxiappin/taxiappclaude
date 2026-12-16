import { useState, useEffect } from 'react'

export function OfflineBanner() {
  const [status, setStatus] = useState<'online' | 'offline' | 'back' | null>(null)

  useEffect(() => {
    const goOffline = () => setStatus('offline')
    const goOnline = () => { setStatus('back'); setTimeout(() => setStatus(null), 3000) }
    if (!navigator.onLine) setStatus('offline')
    window.addEventListener('offline', goOffline)
    window.addEventListener('online', goOnline)
    return () => { window.removeEventListener('offline', goOffline); window.removeEventListener('online', goOnline) }
  }, [])

  if (!status) return null
  return (
    <div className={'offline-banner' + (status === 'back' ? ' back' : '')}>
      {status === 'offline' ? '📶 No internet connection — some features may not work' : '✓ Back online'}
    </div>
  )
}
