// A PNG of the whole graph (every node, link, and section), for the
// "Export as image" menu item. Uses html-to-image on React Flow's viewport, the
// approach React Flow's docs recommend, framed around the nodes rather than
// what's on screen.
import { toBlob } from 'html-to-image'
import type { Rect } from '@xyflow/react'

// Space around the graph, in graph units.
const PADDING = 40
// The longest side of the image before scaling for sharpness. Larger graphs are
// shrunk to fit, so the image stays within what browsers can draw.
const MAX_SIDE = 4000
const PIXEL_RATIO = 2

// Controls that only make sense on screen: link handles ("+") and section resize corners.
const ON_SCREEN_ONLY = ['react-flow__handle', 'react-flow__resize-control']

export async function graphImage(wrapper: HTMLElement, bounds: Rect): Promise<Blob> {
  const viewport = wrapper.querySelector<HTMLElement>('.react-flow__viewport')
  if (!viewport) throw new Error('The graph is not on screen.')

  const fullWidth = bounds.width + PADDING * 2
  const fullHeight = bounds.height + PADDING * 2
  const zoom = Math.min(1, MAX_SIDE / fullWidth, MAX_SIDE / fullHeight)
  const width = Math.ceil(fullWidth * zoom)
  const height = Math.ceil(fullHeight * zoom)
  // The canvas color of the current theme (light or dark).
  const background = getComputedStyle(wrapper).getPropertyValue('--color-base-200').trim() || '#ffffff'

  const blob = await toBlob(viewport, {
    backgroundColor: background,
    width,
    height,
    pixelRatio: PIXEL_RATIO,
    style: {
      width: `${width}px`,
      height: `${height}px`,
      transform: `translate(${(PADDING - bounds.x) * zoom}px, ${(PADDING - bounds.y) * zoom}px) scale(${zoom})`,
    },
    filter: (node) => !(node instanceof Element && ON_SCREEN_ONLY.some((c) => node.classList.contains(c))),
  })
  if (!blob) throw new Error('The browser could not draw the image.')
  return blob
}
