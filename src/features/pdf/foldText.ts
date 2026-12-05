// Makes paper text and quotes comparable. Used by findQuote (finding a quote in
// the rendered PDF) and verifyQuotes (checking a quote against the page text),
// so a quote that one accepts the other accepts too.
//
// PDF text is messy: words are split across spans, lines end in hyphens,
// "fi" may be a single ligature character, and quotes may be curly. So both
// texts are compared with ligatures expanded, quotes straightened, everything
// lowercase, and whitespace and dashes removed.

// Whitespace, soft hyphens, and the various dashes.
export const SKIP = /[\s­‐-―-]/

// Folds one character. It may become several ("ﬁ" → "fi"), some of which may
// be SKIP characters the caller should drop.
export function fold(char: string): string {
  return char
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[‘’‛′]/g, "'")
    .replace(/[“”„″]/g, '"')
}

// Folds a whole string and drops the SKIP characters.
export function foldAll(text: string): string {
  let out = ''
  for (const char of text) {
    for (const c of fold(char)) {
      if (!SKIP.test(c)) out += c
    }
  }
  return out
}
