// Top-level flow: upload a PDF → read its text → ask the server for a graph →
// check quotes → show results. Picks which page is on screen.
//
// Every opened paper is saved in this browser (features/library), and the URL
// names it (#paper=<id>), so a refresh reopens it and the landing page can
// list it under Recent papers.
import { useEffect, useRef, useState } from 'react'
import { requestGraph } from '@/features/upload/requestGraph'
import { extractText } from '@/features/upload/extractText'
import { loadPaper, paperIdFromHash, savePaper, type SavedPaper } from '@/features/library/library'
import { adoptOldSaves, computePaperId } from '@/features/library/paperId'
import { verifyQuotes } from '@/features/upload/verifyQuotes'
import ErrorPage from '@/pages/ErrorPage'
import LandingPage from '@/pages/LandingPage'
import LoadingPage, { OpeningPage, type LoadingStage } from '@/pages/LoadingPage'
import ResultsPage from '@/pages/ResultsPage'
import { sampleGraph } from '@/data/sampleGraph'
import { samplePages } from '@/data/samplePages'

// Dev shortcut: open /?sample to view the sample graph without uploading a paper.
const useSample =
  import.meta.env.DEV && new URLSearchParams(window.location.search).has('sample')

// Puts the open paper in the URL without adding a history entry.
function setHash(id: string) {
  history.replaceState(null, '', `#paper=${id}`)
}

function clearHash() {
  history.replaceState(null, '', window.location.pathname + window.location.search)
}

function App() {
  // The PDF being processed (shown on the loading and error pages).
  const [file, setFile] = useState<File | null>(null)
  // The paper on screen, once it's ready.
  const [paper, setPaper] = useState<SavedPaper | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [stage, setStage] = useState<LoadingStage>('reading')
  // True while reopening the paper named in the URL after a refresh.
  const [restoring, setRestoring] = useState(() => !useSample && paperIdFromHash(window.location.hash) !== null)
  // Bumped by every upload and reset, so an older upload that finishes late
  // doesn't replace what's on screen.
  const run = useRef(0)
  // Stops the graph request when the user cancels.
  const request = useRef<AbortController | null>(null)

  function show(next: SavedPaper) {
    setFile(next.file)
    setPaper(next)
    setError(null)
    setHash(next.id)
  }

  // Reopens the paper in the URL, if it's saved here.
  useEffect(() => {
    if (useSample) return
    const id = paperIdFromHash(window.location.hash)
    if (!id) return
    let cancelled = false
    loadPaper(id)
      .catch((e) => {
        console.warn('Could not open the saved paper:', e)
        return null
      })
      .then((saved) => {
        if (cancelled) return
        if (saved) show(saved)
        else clearHash()
        setRestoring(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (useSample && !file) {
    return (
      <ResultsPage
        graph={sampleGraph}
        file={null}
        paperId="sample"
        pages={samplePages}
        fileName="sample.pdf"
        onReset={() => (window.location.search = '')}
      />
    )
  }

  async function handleUpload(newFile: File) {
    const thisRun = ++run.current
    const current = () => run.current === thisRun
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setFile(newFile)
    setPaper(null)
    setError(null)
    setStage('reading')

    try {
      const id = await computePaperId(newFile)
      adoptOldSaves(newFile, id)
      const pages = await extractText(newFile)
      if (!current()) return
      setStage('extracting')
      const result = await requestGraph(pages, controller.signal)
      if (!current()) return
      setStage('checking')
      const ready: SavedPaper = { id, file: newFile, pages, graph: verifyQuotes(result, pages) }
      show(ready)
      // Saving can fail (private browsing, storage full); the paper still opens.
      savePaper(ready).catch((e) => console.warn('Could not save the paper in this browser:', e))
    } catch (e) {
      if (current()) setError(e instanceof Error ? e.message : 'Something went wrong.')
    }
  }

  function reset() {
    run.current++
    request.current?.abort()
    request.current = null
    setFile(null)
    setPaper(null)
    setError(null)
    clearHash()
  }

  if (restoring) {
    return <OpeningPage />
  }

  if (paper) {
    return (
      <ResultsPage
        graph={paper.graph}
        file={paper.file}
        paperId={paper.id}
        pages={paper.pages}
        fileName={paper.file.name}
        onReset={reset}
      />
    )
  }

  if (!file) {
    return <LandingPage onUpload={handleUpload} onOpen={show} />
  }

  if (error) {
    return (
      <ErrorPage
        message={error}
        onRetry={() => handleUpload(file)}
        onReset={reset}
      />
    )
  }

  return <LoadingPage fileName={file.name} stage={stage} onCancel={reset} />
}

export default App
