// Packages the app for Vercel in its Build Output format (.vercel/output):
// the built site from dist/ as static files, and the Express API (server/vercel.ts)
// bundled into one file and served as a function at each /api/... path.
// Run by `npm run build:vercel` after `npm run build`. Settings: vercel.json.
import { build } from 'esbuild'
import { cp, mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const OUT = '.vercel/output'
// Every API path. Each gets its own copy of the function, so the path the app
// asks for reaches Express unchanged.
const ROUTES = ['extract', 'ask', 'related', 'access']

await rm(OUT, { recursive: true, force: true })
await cp('dist', join(OUT, 'static'), { recursive: true })

const bundle = join(OUT, 'api-bundle', 'index.mjs')
await build({
  entryPoints: ['server/vercel.ts'],
  outfile: bundle,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  // Express and other CommonJS packages call require(), which ESM doesn't have.
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  logLevel: 'warning',
})

const functionConfig = {
  runtime: 'nodejs22.x',
  handler: 'index.mjs',
  launcherType: 'Nodejs',
  // Plain Node request and response, so Express reads the body itself.
  shouldAddHelpers: false,
  // Seconds. Reading a long paper can take over a minute.
  maxDuration: 300,
}

for (const route of ROUTES) {
  const dir = join(OUT, 'functions', 'api', `${route}.func`)
  await mkdir(dir, { recursive: true })
  await cp(bundle, join(dir, 'index.mjs'))
  await writeFile(join(dir, 'package.json'), JSON.stringify({ type: 'module' }))
  await writeFile(join(dir, '.vc-config.json'), JSON.stringify(functionConfig, null, 2))
}
await rm(join(OUT, 'api-bundle'), { recursive: true })

await writeFile(join(OUT, 'config.json'), JSON.stringify({ version: 3, routes: [{ handle: 'filesystem' }] }, null, 2))
console.log(`Vercel output written to ${OUT} (API: ${ROUTES.map((r) => `/api/${r}`).join(', ')})`)
