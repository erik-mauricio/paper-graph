// A claim, evidence, or note card on the canvas, with its "+" link handle,
// whole-card drop target, and quick-actions bar. Registered in GraphView.tsx.
import { Handle, NodeToolbar, Position, useConnection, type NodeProps } from '@xyflow/react'
import { useContext } from 'react'
import type { ArgumentFlowNode, ClaimWeakness } from '@/features/graph/model/layout'
import { NODE_HEIGHT, NODE_WIDTH } from '@/features/graph/model/layout'
import { TYPE_BADGE, TYPE_BORDER, typeLabel } from '@/components/nodeTypes'
import LockIcon from '@/components/LockIcon'
import { GraphActionsContext } from './graphActions'

// Warnings on claims nothing backs up (graphQueries getWeakSpots).
const WEAKNESS: Record<ClaimWeakness, { label: string; title: string }> = {
  'no-evidence': { label: 'no evidence', title: 'Nothing in the graph backs up or challenges this claim' },
  'only-challenged': { label: 'only challenged', title: 'Everything linked to this claim challenges it' },
}

function ArgumentNode({ id, data, selected }: NodeProps<ArgumentFlowNode>) {
  const { node } = data
  const actions = useContext(GraphActionsContext)
  const locked = actions?.isLocked(id) ?? false
  const partial = node.source?.support === 'partial'

  // The node a link is being drawn from: by dragging a "+", or in link mode.
  const draggingFrom = useConnection((c) => (c.inProgress ? c.fromNode.id : null))
  const linkingFrom = draggingFrom ?? actions?.linkSource ?? null
  const isLinkSource = linkingFrom === id
  const canDrop = Boolean(linkingFrom && !isLinkSource && actions?.canLink(linkingFrom, id))
  // While linking, nodes that can't take the link fade back.
  const blocked = Boolean(linkingFrom && !isLinkSource && !canDrop)

  return (
    <div
      style={{ width: NODE_WIDTH, height: NODE_HEIGHT }}
      className={`relative flex flex-col gap-1.5 rounded-box border-2 bg-base-100 p-3 shadow-sm transition ${
        TYPE_BORDER[node.type]
      } ${selected ? 'shadow-lg ring-2 ring-primary/40' : ''} ${
        canDrop ? 'outline-2 outline-offset-4 outline-primary outline-dashed' : ''
      } ${blocked ? 'opacity-40' : ''} ${actions?.linkSource && canDrop ? 'cursor-pointer' : ''}`}
    >
      {/* The whole card is where a link can be dropped. It only catches the
          pointer while a link is being drawn, so the card still drags normally. */}
      <Handle
        type="target"
        position={Position.Left}
        isConnectableStart={false}
        className="graph-drop-target"
        style={{ pointerEvents: draggingFrom && !isLinkSource ? 'all' : 'none' }}
      />

      <NodeToolbar isVisible={selected && !linkingFrom} position={Position.Top} offset={8}>
        <div className="join shadow-md" role="toolbar" aria-label="Node actions">
          <button
            type="button"
            className="btn btn-xs join-item"
            onClick={() => actions?.onEditNode(id)}
          >
            Edit
          </button>
          <button
            type="button"
            className="btn btn-xs join-item"
            onClick={(e) => actions?.onPlusClick(id, e.currentTarget.getBoundingClientRect())}
          >
            + Link
          </button>
          <button
            type="button"
            className="btn btn-xs join-item"
            title="Lock on screen (L)"
            onClick={() => actions?.onToggleLock(id)}
          >
            {locked ? 'Unlock' : 'Lock'}
          </button>
          <button
            type="button"
            className="btn btn-xs join-item text-error"
            onClick={() => actions?.onDeleteNode(id)}
          >
            Delete
          </button>
        </div>
      </NodeToolbar>

      <div className="flex items-center gap-1.5">
        <span className={`badge badge-sm ${TYPE_BADGE[node.type].className}`}>
          {typeLabel(node.type, data.claimLabel)}
        </span>
        {locked && (
          <span className="text-base-content/50" title="Locked on screen">
            <LockIcon />
            <span className="sr-only">Locked on screen</span>
          </span>
        )}
        {node.source && <span className="badge badge-ghost badge-xs">p. {node.source.page}</span>}
        {node.origin === 'user' && (
          <span className="badge badge-outline badge-xs" title="You added this">
            yours
          </span>
        )}
        {node.edited && (
          <span className="badge badge-outline badge-xs" title="You changed what the AI wrote">
            edited
          </span>
        )}
        {(data.weakness || node.source?.verified === false || partial) && (
          <span className="ml-auto flex gap-1">
            {data.weakness && (
              <span className="badge badge-xs badge-warning" title={WEAKNESS[data.weakness].title}>
                {WEAKNESS[data.weakness].label}
              </span>
            )}
            {node.source?.verified === false && (
              <span className="badge badge-xs badge-warning" title="This quote was not found in the paper's text">
                unverified
              </span>
            )}
            {partial && (
              <span
                className="badge badge-xs badge-warning"
                title={`The quote only partly backs this${node.source?.gap ? `: ${node.source.gap}` : ''}`}
              >
                partly supported
              </span>
            )}
          </span>
        )}
      </div>

      <p className="line-clamp-3 font-reading text-sm leading-snug">{node.text}</p>

      {/* Drag the "+" onto another node to link them, or onto empty space to
          make a new linked node. Click it for more options. */}
      <Handle
        type="source"
        position={Position.Right}
        className="graph-plus"
        title="Drag to link · click for options"
        aria-label="Link this node"
        onClick={(e) => {
          // Open the menu without also selecting the node (and opening its panel).
          e.stopPropagation()
          actions?.onPlusClick(id, e.currentTarget.getBoundingClientRect())
        }}
      >
        <span aria-hidden="true">+</span>
      </Handle>
    </div>
  )
}

export default ArgumentNode
