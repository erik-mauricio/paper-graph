// Runs the API locally on port 3001 (npm run server, or npm run dev with the
// app). The routes are in app.ts. On Vercel, vercel.ts runs them instead.
import { app } from './app.ts'

const PORT = Number(process.env.PORT) || 3001

if (!process.env.GEMINI_API_KEY) {
  console.error('Missing GEMINI_API_KEY. Add it to the .env file in the project root.')
  process.exit(1)
}

app.listen(PORT, () => {
  console.log(`API server listening on http://localhost:${PORT}`)
})
