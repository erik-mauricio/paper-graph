// fetch() for our own API: adds the access code the user entered (AccessGate),
// if any. The server only checks it when ACCESS_CODE is set (server/access.ts).
const STORAGE_KEY = 'access-code'

export function getAccessCode(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

export function setAccessCode(code: string) {
  try {
    localStorage.setItem(STORAGE_KEY, code)
  } catch {
    // Storage blocked: the code is asked for again next visit.
  }
}

export function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  const code = getAccessCode()
  if (code) headers.set('X-Access-Code', code)
  return fetch(path, { ...init, headers })
}

// Asks the server whether the saved code works (or none is needed).
// Only a clear "no" (401) counts as needing a code: if the server can't be
// reached, the app opens anyway and shows that error where the API is used.
export async function hasAccess(): Promise<boolean> {
  try {
    const response = await apiFetch('/api/access')
    return response.status !== 401
  } catch {
    return true
  }
}
