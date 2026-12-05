// The search box and "show only" chips over the graph. Enter jumps to the next
// match (Shift+Enter: previous), Escape clears the search. Ctrl/Cmd+F focuses
// it (GraphView). State lives in canvas/useGraphFilter.ts.
import type { KeyboardEvent, RefObject } from 'react'
import type { FilterChip } from '@/features/graph/model/filter'
import type { GraphFilterState } from '@/features/graph/canvas/useGraphFilter'

type GraphFilterBarProps = {
  filter: GraphFilterState
  inputRef: RefObject<HTMLInputElement | null>
  // How many nodes each chip would show, for the counts on the chips.
  counts: Record<FilterChip, number>
  // Centers and selects a match.
  onJump: (id: string) => void
  shortcut: string
}

// Each chip's label and its color when on (the node type colors, warning for weak spots).
const CHIPS: { chip: FilterChip; label: string; onClass: string }[] = [
  { chip: 'claim', label: 'Claims', onClass: 'btn-primary' },
  { chip: 'evidence', label: 'Evidence', onClass: 'btn-secondary' },
  { chip: 'method', label: 'Methods', onClass: 'btn-success' },
  { chip: 'note', label: 'Notes', onClass: 'btn-accent' },
  { chip: 'weak', label: 'Weak spots', onClass: 'btn-warning' },
]

function GraphFilterBar({ filter, inputRef, counts, onJump, shortcut }: GraphFilterBarProps) {
  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault()
      const id = filter.step(e.shiftKey ? -1 : 1)
      if (id) onJump(id)
    } else if (e.key === 'Escape') {
      // Clear the search, but don't also close the node panel.
      e.stopPropagation()
      filter.setQuery('')
      e.currentTarget.blur()
    }
  }

  const status = !filter.active
    ? null
    : filter.matchCount === 0
      ? 'No matches'
      : filter.position
        ? `${filter.position} of ${filter.matchCount}`
        : `${filter.matchCount} ${filter.matchCount === 1 ? 'match' : 'matches'}`

  return (
    <div role="search" aria-label="Search the graph" className="flex max-w-[calc(100vw-2rem)] flex-col gap-1.5">
      <label className="input input-sm w-72 max-w-full shadow-sm">
        <svg className="h-4 w-4 shrink-0 opacity-50" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          ref={inputRef}
          type="search"
          className="grow"
          placeholder="Search nodes and quotes"
          aria-label="Search nodes and quotes"
          value={filter.query}
          onChange={(e) => filter.setQuery(e.target.value)}
          onKeyDown={onKeyDown}
        />
        {status ? (
          <span className="text-xs whitespace-nowrap text-base-content/60" aria-live="polite">
            {status}
          </span>
        ) : (
          <kbd className="kbd kbd-xs hidden lg:inline-flex">{shortcut}</kbd>
        )}
      </label>

      <div role="group" aria-label="Show only" className="flex flex-wrap items-center gap-1">
        {CHIPS.map(({ chip, label, onClass }) => {
          const on = filter.chips.has(chip)
          return (
            <button
              key={chip}
              type="button"
              aria-pressed={on}
              className={`btn btn-xs shadow-sm ${on ? onClass : 'bg-base-100'}`}
              disabled={!on && counts[chip] === 0}
              onClick={() => filter.toggleChip(chip)}
            >
              {label}
              <span className="opacity-60">{counts[chip]}</span>
            </button>
          )
        })}
        {filter.active && (
          <button type="button" className="btn btn-ghost btn-xs" onClick={filter.clear}>
            Clear
          </button>
        )}
      </div>
    </div>
  )
}

export default GraphFilterBar
