import { useEffect, useRef, useState } from 'react'

/**
 * Stand-in for the WebGL graph renderer. It does no drawing that matters; it exists to show
 * whether the framework keeps it mounted. A real renderer uploads the graph to the GPU on mount,
 * so every extra mount is a visible stall.
 *
 * This file is identical in both candidates (`measure/check-identical.mjs` verifies it).
 */

// Module scope: survives client-side navigation, is reset by a full page load.
let mountsInThisDocument = 0

const SESSION_MOUNTS = 'graphCanvas.mounts'
const SESSION_UNMOUNTS = 'graphCanvas.unmounts'

function bumpSessionCounter(key: string): number {
  const next = Number(sessionStorage.getItem(key) ?? '0') + 1
  sessionStorage.setItem(key, String(next))
  return next
}

export interface GraphCanvasProps {
  sel?: string | undefined
  depth: string
  types: readonly string[]
  path?: readonly [string, string] | undefined
  view: string
  label: string
}

interface MountInfo {
  /** Mounts since this tab was opened: survives full page loads (sessionStorage). */
  session: number
  /** Mounts since the last full page load. */
  document: number
  /** Random id of this mounted instance: changes exactly when the component is remounted. */
  instance: string
}

export function GraphCanvas({ sel, depth, types, path, view, label }: GraphCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [info, setInfo] = useState<MountInfo | null>(null)

  useEffect(() => {
    mountsInThisDocument += 1
    setInfo({
      session: bumpSessionCounter(SESSION_MOUNTS),
      document: mountsInThisDocument,
      instance: Math.random().toString(36).slice(2, 8),
    })
    return () => {
      bumpSessionCounter(SESSION_UNMOUNTS)
    }
  }, [])

  // Redraw on every state change. This must not need a remount.
  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, 640, 120)
    ctx.font = '14px sans-serif'
    ctx.fillText(`view=${view} depth=${depth} types=${types.join('+')}`, 12, 30)
    ctx.fillText(`sel=${sel ?? '-'} path=${path ? path.join('>') : '-'}`, 12, 60)
  }, [sel, depth, types, path, view])

  return (
    <figure data-testid="graph-canvas" style={{ margin: 0, border: '1px solid #999', padding: 8 }}>
      <canvas ref={canvasRef} width={640} height={120} data-testid="graph-canvas-element" />
      <figcaption>
        {label}: <output data-testid="mounts-session">{info?.session ?? 0}</output>
        {' · '}
        <small>
          document <output data-testid="mounts-document">{info?.document ?? 0}</output>, instance{' '}
          <output data-testid="instance-id">{info?.instance ?? '-'}</output>
        </small>
      </figcaption>
    </figure>
  )
}
