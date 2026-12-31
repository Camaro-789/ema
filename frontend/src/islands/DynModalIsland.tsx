/**
 * DynModalIsland.tsx — contenedor genérico `#dynModal` del POP (Armario v25).
 * Sustituye al `div#dynModal.ov` con estilos inline que creaba engineModals.ts.
 * El contenido lo siguen construyendo los formularios del motor; esta isla solo
 * aporta el shell ModalShell (portal, Escape, foco y capa z estándar).
 */
import React, { useLayoutEffect, useRef } from "react"
import { ModalShell } from "@/components/ui/modal-shell"
import type { DynModalPayload } from "@/lib/pop/dynModalTypes"

export interface DynModalIslandProps {
  payload: DynModalPayload | null
  onClose: () => void
}

export const DynModalIsland: React.FC<DynModalIslandProps> = ({ payload, onClose }) => {
  const hostRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const host = hostRef.current
    if (!host || !payload) return
    host.replaceChildren(...payload.nodes)
  }, [payload])

  if (!payload) return null

  return (
    <ModalShell
      open
      onClose={onClose}
      eyebrow="Armario POP"
      title={payload.title}
      widthClassName="w-fit min-w-0 max-w-[95vw]"
      bodyClassName="p-0 min-h-0 overflow-auto"
    >
      <div id="dynModal" ref={hostRef} />
    </ModalShell>
  )
}
