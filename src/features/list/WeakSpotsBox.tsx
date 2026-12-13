// The box at the top of the List view naming the graph's weak spots
// (graphQueries getWeakSpots): claims with nothing behind them, claims that are
// only challenged, quotes not found in the paper, and quotes that only partly
// back their node. Hidden when there are none.
import type { ReactNode } from 'react'
import type { GraphNode } from '@shared/graph'
import { countWeakSpots, type WeakSpots } from '@/features/graph/model/graphQueries'
import TypeBadge from '@/components/TypeBadge'

type WeakSpotsBoxProps = {
  spots: WeakSpots
  claimLabels: Map<string, string>
  // Opens a claim in the list and scrolls to it.
  onGoToClaim: (id: string) => void
  onShowInPdf?: (node: GraphNode) => void
}

function WeakSpotsBox({ spots, claimLabels, onGoToClaim, onShowInPdf }: WeakSpotsBoxProps) {
  const count = countWeakSpots(spots)
  if (count === 0) return null

  return (
    <section aria-labelledby="weak-spots" className="alert alert-warning alert-soft items-start">
      {/* The warning color is for the heading; the rest stays readable body text. */}
      <div className="flex w-full flex-col gap-3 text-base-content">
        <div>
          <h2 id="weak-spots" className="font-semibold text-warning">
            Weak spots ({count})
          </h2>
          <p className="text-sm text-base-content/70">
            Places where the argument looks thin, or where the AI's quote couldn't be found in the paper or
            backs only part of what it says.
          </p>
        </div>

        <Group title="Nothing backs these claims up" nodes={spots.noEvidence}>
          {(node) => (
            <ClaimButton node={node} label={claimLabels.get(node.id)} onClick={() => onGoToClaim(node.id)} />
          )}
        </Group>

        <Group title="Only challenged, never backed up" nodes={spots.onlyChallenged}>
          {(node) => (
            <ClaimButton node={node} label={claimLabels.get(node.id)} onClick={() => onGoToClaim(node.id)} />
          )}
        </Group>

        <Group title="Quote not found word-for-word in the PDF" nodes={spots.unverified}>
          {(node) => (
            <div className="flex items-start gap-2">
              <TypeBadge type={node.type} number={claimLabels.get(node.id)} className="shrink-0" />
              <span className="flex-1 font-reading text-sm">{node.text}</span>
              {onShowInPdf && (
                <button type="button" className="btn btn-ghost btn-xs shrink-0" onClick={() => onShowInPdf(node)}>
                  Check in PDF
                </button>
              )}
            </div>
          )}
        </Group>

        <Group title="Quote only partly backs this" nodes={spots.partial}>
          {(node) => (
            <div className="flex items-start gap-2">
              <TypeBadge type={node.type} number={claimLabels.get(node.id)} className="shrink-0" />
              <div className="flex flex-1 flex-col">
                <span className="font-reading text-sm">{node.text}</span>
                {node.source?.gap && <span className="text-xs text-base-content/70">{node.source.gap}</span>}
              </div>
              {onShowInPdf && (
                <button type="button" className="btn btn-ghost btn-xs shrink-0" onClick={() => onShowInPdf(node)}>
                  Check in PDF
                </button>
              )}
            </div>
          )}
        </Group>
      </div>
    </section>
  )
}

function Group({
  title,
  nodes,
  children,
}: {
  title: string
  nodes: GraphNode[]
  children: (node: GraphNode) => ReactNode
}) {
  if (nodes.length === 0) return null
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-xs font-semibold tracking-wide text-base-content/60 uppercase">{title}</h3>
      <ul className="flex flex-col gap-1">
        {nodes.map((node) => (
          <li key={node.id}>{children(node)}</li>
        ))}
      </ul>
    </div>
  )
}

function ClaimButton({ node, label, onClick }: { node: GraphNode; label?: string; onClick: () => void }) {
  return (
    <button type="button" className="flex w-full items-start gap-2 text-left hover:underline" onClick={onClick}>
      <TypeBadge type={node.type} number={label} className="shrink-0" />
      <span className="font-reading text-sm">{node.text}</span>
    </button>
  )
}

export default WeakSpotsBox
