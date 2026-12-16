import { useEffect, useRef } from 'react'

/** The marketing landing page. Served as /landing.html; the single-file build carries it inline (window.__LANDING). */
export default function Landing({ onOpen }: { onOpen: (to: string) => void }) {
  const frame = useRef<HTMLIFrameElement>(null), doc = (window as any).__LANDING as string | undefined
  useEffect(() => {
    const h = (e: MessageEvent) => { if (e.data?.tx === 'open') onOpen(String(e.data.to)) }
    window.addEventListener('message', h); return () => window.removeEventListener('message', h)
  }, [onOpen])
  // the vehicle pictures live in the app; hand them to the page so it works from a single file too
  const loaded = () => { const v = (window as any).__VEH; if (v) frame.current?.contentWindow?.postMessage({ tx: 'veh', map: v }, '*') }
  return (
    <div className="landing">
      <iframe ref={frame} title="Taxiapp" className="landing-frame" onLoad={loaded} sandbox="allow-scripts allow-same-origin" {...(doc ? { srcDoc: doc } : { src: '/landing.html' })} />
    </div>)
}
