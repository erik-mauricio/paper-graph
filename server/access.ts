// An optional shared access code, so only the people it's given to can use the
// API (and the Gemini key behind it). Set ACCESS_CODE to turn it on; the app
// sends the code in the X-Access-Code header (src/features/access/).
import { createHash, timingSafeEqual } from 'node:crypto'
import type { RequestHandler } from 'express'

const hash = (text: string) => createHash('sha256').update(text).digest()

export function accessChecker(code: string | undefined): RequestHandler {
  const expected = code?.trim() ? hash(code.trim()) : null
  return (req, res, next) => {
    if (!expected) return next()
    const given = req.get('x-access-code')?.trim() ?? ''
    // Compared as hashes in constant time, so response timing doesn't leak the code.
    if (timingSafeEqual(hash(given), expected)) return next()
    res.status(401).json({ error: 'This needs the access code. Reload the page to enter it.' })
  }
}

export const checkAccess = accessChecker(process.env.ACCESS_CODE)
