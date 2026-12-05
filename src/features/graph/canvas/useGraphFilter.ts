// The graph's search box and "show only" chips: what's typed, which chips are
// on, the nodes that match, and stepping through them with Enter. Nodes that
// don't match are dimmed by GraphView. The matching rules are in model/filter.ts.
import { useMemo, useState } from 'react'
import type { PaperGraph } from '@shared/graph'
import { filterNodes, isFiltering, type FilterChip } from '@/features/graph/model/filter'

export function useGraphFilter(graph: PaperGraph) {
  const [query, setQueryState] = useState('')
  const [chips, setChips] = useState<ReadonlySet<FilterChip>>(new Set())
  // Which match Enter last jumped to (-1: none yet).
  const [current, setCurrent] = useState(-1)

  const active = isFiltering({ query, chips })
  const matches = useMemo(
    () => (active ? filterNodes(graph, { query, chips }).map((n) => n.id) : []),
    [active, graph, query, chips],
  )
  // Null when nothing is being filtered, so nothing is dimmed.
  const matchIds = useMemo(() => (active ? new Set(matches) : null), [active, matches])

  function setQuery(next: string) {
    setQueryState(next)
    setCurrent(-1)
  }

  function toggleChip(chip: FilterChip) {
    setChips((on) => {
      const next = new Set(on)
      if (next.has(chip)) next.delete(chip)
      else next.add(chip)
      return next
    })
    setCurrent(-1)
  }

  // The next (or previous) match after the last one jumped to, wrapping around.
  function step(direction: 1 | -1): string | null {
    if (!matches.length) return null
    const index = current < 0 ? (direction === 1 ? 0 : matches.length - 1) : (current + direction + matches.length) % matches.length
    setCurrent(index)
    return matches[index]
  }

  function clear() {
    setQuery('')
    setChips(new Set())
  }

  return {
    query,
    setQuery,
    chips,
    toggleChip,
    active,
    matchIds,
    matchCount: matches.length,
    // 1-based position of the last match jumped to, or 0.
    position: current >= 0 && current < matches.length ? current + 1 : 0,
    step,
    clear,
  }
}

export type GraphFilterState = ReturnType<typeof useGraphFilter>
