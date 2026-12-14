# PaperGraph

PaperGraph turns a research paper into an interactive **argument graph**. Upload a PDF and an AI model (Gemini) pulls out the paper's main claims and the evidence for and against them. It also pulls out how the study was done (its design, its control and treatment groups, and what it measured) and shows that both as an Overview page and as a "Methods & study design" section in the graph. Every node links back to the exact passage in the PDF, so you can check the AI's reading instead of trusting a summary. You can edit the graph (with undo and redo), search and filter it, add your own notes and links, group nodes into sections, and highlight the PDF side by side.

It's a course project aimed at students and early-career programmers reading technical papers.

**Repository:** https://github.com/erik-mauricio/paper-graph

## Requirements

- **Node.js 20.19+ or 22.12+** (Vite 8 needs one of these) and npm
- **A Gemini API key**, free from [Google AI Studio](https://aistudio.google.com/apikey)
- **Google Chrome**, only if you want to run the browser tests

`npm install` installs everything else. The main packages are:

| Package | Used for |
|---|---|
| `react`, `react-dom` | The app's UI |
| `@xyflow/react`, `@dagrejs/dagre` | Drawing the graph and laying it out |
| `pdfjs-dist` | Reading and showing the PDF in the browser |
| `tailwindcss`, `daisyui` | Styling and themes |
| `express` | The API server |
| `@google/genai` | Calling Gemini |
| `html-to-image` | PNG export |
| `vite`, `typescript`, `tsx`, `concurrently` | Building and running in development |
| `vitest`, `@playwright/test`, `eslint` | Tests and linting |

## Installation and setup

1. Clone the repository and install the dependencies:

   ```bash
   git clone https://github.com/erik-mauricio/paper-graph.git
   cd paper-graph
   npm install
   ```

2. Create a file named `.env` in the project folder with at least your Gemini key:

   ```bash
   GEMINI_API_KEY=your-key
   ```

### Environment variables

| Variable | Required? | What it does |
|---|---|---|
| `GEMINI_API_KEY` | **Yes** | Key for the Gemini API. The server won't start without it. |
| `GEMINI_MODEL` | No | A Gemini model to try first. It falls back to `gemini-3.6-flash`, then `gemini-3.5-flash-lite`. |
| `SEMANTIC_SCHOLAR_API_KEY` | No | Makes related-work lookups more reliable. Free from semanticscholar.org. |
| `ACCESS_CODE` | No | If set, people must enter this code before they can use the app. Recommended when deployed. |
| `PORT` | No | Port for the API server. Default `3001`. |
| `SIMULATE_BUSY` | No | Set to `1` to make every Gemini call fail as "busy", for testing the retry path. |

`.env` holds secrets and is not committed.

## Running PaperGraph

```bash
npm run dev
```

This starts the app at **http://localhost:5173** and the API server at port 3001, and both reload when you change code. Open the app, upload a PDF, and wait for the graph. The first run on a paper takes a while because it calls Gemini. After that it's cached, so opening the same paper again is fast.

To try the UI without an API key, open **http://localhost:5173/?sample**. It loads a built-in sample graph and makes no Gemini calls.

For a production build, run `npm run build` (the output goes to `dist/`). To deploy, see [Deploying](#deploying-vercel-free-plan).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Vite (app) and the API server together, with reload |
| `npm run check` | Lint, unit tests, typecheck, and build. **Run before opening a PR.** |
| `npm run test` | Unit tests (Vitest), next to the code as `*.test.ts` |
| `npm run test:e2e` | Browser tests (Playwright, in `e2e/`) against `/?sample` on port 5199. They use your installed Chrome. |
| `npm run typecheck` | TypeScript only |
| `npm run server` | Only the API server |
| `npm run build:vercel` | Build, then package the app for Vercel in `.vercel/output` (see Deploying) |

## Deploying (Vercel, free plan)

The site is served as static files and the Express API runs as a Vercel function. `scripts/build-vercel.mjs` writes both in Vercel's Build Output format, and `vercel.json` tells Vercel to run it.

1. On vercel.com: **Add New → Project**, import this GitHub repo, and keep the settings `vercel.json` fills in.
2. Under **Settings → Environment Variables**, add:
   - `GEMINI_API_KEY` (required)
   - `ACCESS_CODE` (recommended): a code you give participants. Without it, anyone with the link can use your Gemini quota.
   - `SEMANTIC_SCHOLAR_API_KEY` (optional)
3. Deploy. Every push to `main` deploys again; other branches get preview links.

Things to know:
- The server cache is off on Vercel (functions can't keep files), so each upload calls Gemini, and the same paper can come out slightly differently for two people. A paper a person has opened is saved in their browser, so it doesn't change for them.
- API calls can run for up to 300 seconds (`maxDuration` in the build script). That needs Vercel's **Fluid compute**, which is on by default for new projects; without it the Hobby plan stops calls at 60 seconds.
- Changing `ACCESS_CODE` takes effect on the next deploy. Anyone with the old code is asked for the new one.
- On Gemini's free tier, rate limits are low and Google may use what is sent to improve its products. Tell study participants.

## How it works

```
Upload PDF ──► extractText (pdf.js, in the browser)
                 └ cleanPageText: line breaks kept, running headers dropped, hyphenated words joined
          ──► POST /api/extract (server/app.ts)
                 ├ cache hit? return the saved graph (server/cache.ts) — no API call
                 └ trimPaper (drop references) ─► Gemini with retries ─► graph JSON (shared/graphSchema.ts)
          ──► verifyQuotes: is each quote really in the paper? fix page numbers
          ──► savePaper: PDF, text, and graph kept in IndexedDB (Recent papers, refresh-safe)
          ──► useGraphEditor: the user's edits on top, saved in localStorage
          ──► Graph view (React Flow) · List view · PDF reader with highlights
```

## Where things live

```
shared/                 types + JSON schema used by both server and app
server/                 Express API: app.ts (routes), index.ts (runs it locally), vercel.ts (runs it on
                        Vercel), access.ts (ACCESS_CODE), cache.ts, gemini.ts (model fallback and retries),
                        extraction/ (graph prompt, trimming), ask/ (questions about the paper),
                        related/ (Semantic Scholar lookups)
src/app/                entry point, top-level flow (App.tsx), navbar, theme toggle
src/features/access/    the access code screen, and apiFetch (every API call goes through it)
src/pages/              Landing, Loading, Error, Results (the main screen)
src/features/upload/    picking a PDF, reading its text, calling the API, checking quotes
src/features/graph/
  model/                pure graph logic: queries, layout, link rules and wording
  editor/               the user's edits: editorState.ts (pure rules), history.ts (undo/redo),
                        useGraphEditor (React + storage)
  canvas/               the React Flow canvas, node/link/section components, linking gestures
  ui/                   panels, menus, dialogs, and toasts around the canvas
  export/               Markdown, PNG, and JSON backup exports, and restoring a backup
src/features/list/      the List view
src/features/overview/  the Overview view: summary, background, study design (groups, measures), methods
src/features/library/   the paper id (a hash of the PDF), saved papers in IndexedDB, Recent papers list
src/features/ask/       Ask the paper: the side panel, its conversation, and "Explain this" on a node
                        (turned off for now: set ASK_ENABLED in shared/ask.ts to bring it back)
src/features/related/   Related work in the Overview: reviews, papers it builds on, similar papers
src/features/pdf/       PDF reader, highlights, annotations sidebar
src/components/         small UI pieces shared by several features
src/styles/             theme.css (daisyUI themes), graph.css, pdf.css
src/data/sampleGraph.ts the sample paper behind /?sample (also used by tests)
e2e/                    Playwright browser tests
```

Imports use aliases: `@/…` is `src/…` and `@shared/…` is `shared/…`. Server code uses relative imports with `.ts` extensions, because it runs directly under `tsx`.

## Things that aren't obvious

- **Link direction.**
  - Links are *stored* supporter → supported: `{ from: evidence, to: claim, relation: 'supports' | 'contradicts' }`.
  - They're *drawn* claim-first: claim → "backed by" / "challenged by" → evidence.
  - `model/layout.ts` (`toFlowEdge`) does the flip. All wording comes from `model/relations.ts`.
- **Drawing a link** from A to B means "A is backed by B", except that drawing from evidence onto a claim defaults to the claim being backed (`model/linking.ts`). The relation picker can swap it.
- **Positions inside a section** are relative to the section's corner. Use `absolutePosition` in `editor/editorState.ts` to get canvas coordinates.
- **Saved graph format.** Edits are saved per paper in localStorage with a `version`. Version 1 saves (from before the claim-first layout) are mirrored left-to-right when loaded. If you change the stored shape, bump the version and handle old saves in `readStored` (used by both `parseSaved` and backup files).
- **Where a paper's data lives.** Everything is keyed by the paper id, a hash of the PDF's bytes (`library/paperId.ts`), so renaming a file keeps its edits. The PDF, page text, and AI graph are in IndexedDB (`library/library.ts`, newest 20 kept); graph edits (`graph:<id>`) and highlights (`annotations:<id>`) are in localStorage. The URL hash `#paper=<id>` reopens a saved paper on refresh.
- **Cache and prompt.** The server cache key includes `PROMPT_VERSION` (`server/extraction/prompt.ts`). Bump it whenever the prompt changes, or old cached graphs keep being served. Answers to questions work the same way with `ASK_PROMPT_VERSION` (`server/ask/prompt.ts`).
- **Undo** covers every change to the graph, including Reset and restoring a backup (`editor/history.ts`, up to 50 steps, not saved across reloads). An action that makes several changes, like adding a node with its link or dragging several nodes, goes inside `editor.group()` so it undoes in one step.
- **Search and filter** (`model/filter.ts`) only dim what doesn't match; nothing is hidden, so the layout doesn't jump.
- **Weak spots** (`getWeakSpots` in `model/graphQueries.ts`) are worked out from the graph, not from the AI: claims nothing backs up, claims that are only challenged, and quotes not found in the PDF. They update as the user edits.
- **Limitations** in the Overview are only what the paper itself states. `context.limitations` is missing for graphs made before it was extracted (show nothing) and empty when the paper states none (say so).
- **Highlight colors** (`features/pdf/highlightColors.ts`) are fixed, not theme colors, because they sit on the white PDF page in both themes. Sections blend them with the theme in `oklab` so the hue doesn't shift.
- **Theme names** (`paper`, `paper-dark`) appear in `styles/theme.css`, `app/ThemeToggle.tsx`, and the pre-paint script in `index.html`. Change all three together.
- **Testing the retry path:** `SIMULATE_BUSY=1 npm run server` makes every Gemini call fail as "busy".

## Stack

React 19 + TypeScript, Vite, Tailwind CSS 4 + daisyUI 5, React Flow (`@xyflow/react`) with dagre layout, pdf.js, Express + `@google/genai`, Vitest, Playwright.
