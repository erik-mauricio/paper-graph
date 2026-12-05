// The API as a Vercel function: the same Express app as index.ts, handed to
// Vercel instead of listening on a port. Bundled by scripts/build-vercel.mjs.
import { app } from './app.ts'

export default app
