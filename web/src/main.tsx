import './styles.css'
async function start() {
  if (import.meta.env.VITE_MOCK) await import('./mock') // single-file test build: API runs inside the page
  const [{ createRoot }, { default: App }] = await Promise.all([import('react-dom/client'), import('./App')])
  createRoot(document.getElementById('root')!).render(<App />)
  if ('serviceWorker' in navigator && import.meta.env.PROD && !import.meta.env.VITE_MOCK) navigator.serviceWorker.register('/sw.js').catch(() => {})
}
start()
