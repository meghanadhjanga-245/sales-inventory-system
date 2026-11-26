import { Hono } from 'hono'

// Serves the built React app. The sales/inventory API is a separate FastAPI
// service (see backend/), reached by the browser via VITE_API_URL.
type Env = { ASSETS: Fetcher }

const app = new Hono<{ Bindings: Env }>()

app.get('/api/health', (c) => c.json({ ok: true, service: 'web' }))

app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw))

export default app
