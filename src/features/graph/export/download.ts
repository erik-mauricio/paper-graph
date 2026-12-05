// Saving an export to the user's computer, and a file name for it.

// Starts a download of the blob under the given file name.
export function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  // Give the browser a moment to start the download before letting go of it.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const MAX_LENGTH = 60

// A short file name from the paper's title: "Sleep & Memory: A Study" → "sleep-memory-a-study".
// Long titles are cut at the last whole word that fits.
export function fileBaseName(title: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  if (slug.length <= MAX_LENGTH) return slug || 'paper-graph'

  const cut = slug.slice(0, MAX_LENGTH + 1)
  const lastBreak = cut.lastIndexOf('-')
  return lastBreak > 0 ? cut.slice(0, lastBreak) : slug.slice(0, MAX_LENGTH)
}
