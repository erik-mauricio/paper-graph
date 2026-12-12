// A warning under a quote that, by the AI's rating, backs only part of what its
// node says, with what's missing. Shown by SourceMeta; nothing for other quotes.
import type { Source } from '@shared/graph'

type SupportGapProps = {
  source: Source
}

function SupportGap({ source }: SupportGapProps) {
  if (source.support !== 'partial') return null

  return (
    <div className="flex flex-col gap-1 rounded-box border border-warning/40 bg-warning/10 p-2">
      <span className="badge badge-warning badge-sm self-start">Partly supported</span>
      <p className="text-sm text-base-content/80">
        {source.gap ?? 'The quote backs only part of this.'}
      </p>
    </div>
  )
}

export default SupportGap
