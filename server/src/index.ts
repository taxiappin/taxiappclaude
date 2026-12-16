import { buildApp } from './app.ts'
const { app } = await buildApp()
const port = Number(process.env.PORT ?? 8787)
await app.listen({ port, host: '0.0.0.0' })
console.log(`Taxiapp on http://localhost:${port}  (demo OTP 123456, demo rider 9000000001 / taxiapp123)`)
process.on('SIGINT', async () => { await app.close(); process.exit(0) })
process.on('SIGTERM', async () => { await app.close(); process.exit(0) })
