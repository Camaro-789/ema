/**
 * PwaOfflineBannerIsland.tsx — aviso de estado sin conexión.
 *
 * Sustituye al banner que `lib/app/pwa.ts` creaba con DOM directo y estilos
 * inline. La lógica de conexión y el registro del service worker siguen en
 * `pwa.ts`; esta isla solo pinta el estado con el token de apilamiento.
 */
import React, { useEffect, useState } from "react"
import { IconWifiOff as WifiOff } from "@/lib/ui/icons"
import { Z_CLASS } from "@/lib/ui/zLayers"
import { cn } from "@/lib/utils"

export const PwaOfflineBannerIsland: React.FC = () => {
  const [offline, setOffline] = useState(() =>
    typeof navigator !== "undefined" ? !navigator.onLine : false
  )

  useEffect(() => {
    const actualizar = () => setOffline(!navigator.onLine)
    actualizar()
    window.addEventListener("online", actualizar)
    window.addEventListener("offline", actualizar)
    return () => {
      window.removeEventListener("online", actualizar)
      window.removeEventListener("offline", actualizar)
    }
  }, [])

  if (!offline) return null

  return (
    <div
      id="pwa-offline-banner"
      role="status"
      aria-live="polite"
      className={cn(
        "pointer-events-none fixed bottom-[18px] left-1/2 -translate-x-1/2",
        "flex max-w-[min(92vw,560px)] items-center gap-2 rounded-md border border-slate-700",
        "bg-slate-900 px-3.5 py-2 text-center text-xs font-semibold text-slate-50 shadow-2xl",
        Z_CLASS.offlineBanner
      )}
    >
      <WifiOff className="size-3.5 shrink-0 text-amber-300" aria-hidden="true" />
      <span>
        Sin conexión · mostrando datos guardados. Los cambios de campo se sincronizarán al volver.
      </span>
    </div>
  )
}
