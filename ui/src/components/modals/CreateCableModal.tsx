import React, { useState, useEffect } from "react"
import { useApp } from "@/context/AppContext"
import { api, type FtthTipoItem } from "@/lib/api"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Cable, Loader2, ArrowRight } from "lucide-react"

// Cálculo de distancia geodésica en metros (fórmula Haversine)
function calculateDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3
  const p1 = (lat1 * Math.PI) / 180
  const p2 = (lat2 * Math.PI) / 180
  const dp = ((lat2 - lat1) * Math.PI) / 180
  const dl = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dp / 2) * Math.sin(dp / 2) +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return Math.round(R * c)
}

export const CreateCableModal: React.FC = () => {
  const {
    currentProject,
    cableStartNode,
    setCableStartNode,
    cableEndNode,
    setCableEndNode,
    isCreatingCable,
    setIsCreatingCable,
    refreshFeatures,
  } = useApp()

  const [cableTipos, setCableTipos] = useState<FtthTipoItem[]>([])
  const [selectedTipoId, setSelectedTipoId] = useState<number | null>(null)
  const [reservaM, setReservaM] = useState<number>(3)
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!isCreatingCable || !currentProject) return

    const loadCableTipos = async () => {
      setLoading(true)
      setErrorMsg(null)
      try {
        const list = await api.getTipos("cables", currentProject.id)
        setCableTipos(list)
        if (list.length > 0) {
          setSelectedTipoId(list[0].id)
        }
      } catch (err) {
        console.error("Error al cargar plantillas de cable:", err)
        setErrorMsg("No se pudieron cargar las plantillas de cable.")
      } finally {
        setLoading(false)
      }
    }

    loadCableTipos()
  }, [isCreatingCable, currentProject])

  if (!isCreatingCable || !cableStartNode || !cableEndNode) return null

  const startCoords = cableStartNode.geometry.coordinates
  const endCoords = cableEndNode.geometry.coordinates

  const spanMeters = calculateDistanceMeters(
    startCoords[1],
    startCoords[0],
    endCoords[1],
    endCoords[0]
  )
  const totalLengthMeters = spanMeters + reservaM * 2

  const handleClose = () => {
    setIsCreatingCable(false)
    setCableStartNode(null)
    setCableEndNode(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentProject || !selectedTipoId) return

    setSubmitting(true)
    setErrorMsg(null)

    try {
      await api.createElemento({
        proyecto_id: currentProject.id,
        tipo_id: selectedTipoId,
        categoria: "cables",
        lat: undefined,
        lon: undefined,
        coords_json: [startCoords, endCoords],
        poste_ref_id: undefined,
        propiedades_instancia: {
          extremo_A_id: cableStartNode.properties.id,
          extremo_B_id: cableEndNode.properties.id,
          reserva_m: reservaM,
          reserva_A_m: reservaM,
          reserva_B_m: reservaM,
          postes_intermedios: [cableStartNode.properties.id, cableEndNode.properties.id],
        },
      })

      await refreshFeatures()
      handleClose()
    } catch (err) {
      setErrorMsg((err as Error).message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={isCreatingCable} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className="sm:max-w-md bg-slate-900 border-slate-800 text-slate-100">
        <form onSubmit={handleSubmit}>
          <DialogHeader className="border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-md bg-purple-600/20 border border-purple-500/30 flex items-center justify-center text-purple-400">
                <Cable className="w-4 h-4" />
              </div>
              <div>
                <DialogTitle className="text-white text-base">
                  Tender Tramo de Cable Óptico
                </DialogTitle>
                <p className="text-xs text-slate-400 mt-0.5">
                  Conexión directa entre nodos de infraestructura
                </p>
              </div>
            </div>
          </DialogHeader>

          <div className="py-4 space-y-3.5 text-xs">
            {errorMsg && (
              <div className="p-2.5 rounded-md bg-red-950/50 border border-red-500/40 text-red-200">
                {errorMsg}
              </div>
            )}

            {/* Extremos de Conexión */}
            <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 flex items-center justify-between text-xs">
              <div className="text-center">
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                  Extremo A
                </span>
                <span className="font-bold text-blue-400">
                  {cableStartNode.properties.categoria} #{cableStartNode.properties.numero || cableStartNode.properties.id}
                </span>
              </div>

              <div className="flex flex-col items-center px-3">
                <span className="text-[10px] text-slate-400 font-mono mb-0.5">
                  {spanMeters} m
                </span>
                <ArrowRight className="w-4 h-4 text-slate-500" />
              </div>

              <div className="text-center">
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                  Extremo B
                </span>
                <span className="font-bold text-blue-400">
                  {cableEndNode.properties.categoria} #{cableEndNode.properties.numero || cableEndNode.properties.id}
                </span>
              </div>
            </div>

            {/* Plantilla de Cable */}
            <div>
              <label className="font-semibold text-slate-300 block mb-1">
                Tipo / Plantilla de Cable
              </label>
              {loading ? (
                <div className="flex items-center gap-2 text-slate-400 py-2">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                  <span>Cargando catálogo de cables...</span>
                </div>
              ) : cableTipos.length === 0 ? (
                <div className="text-amber-400 p-2 rounded bg-amber-950/30 border border-amber-500/20">
                  No hay tipos de cable creados en este proyecto.
                </div>
              ) : (
                <select
                  value={selectedTipoId ?? ""}
                  onChange={(e) => setSelectedTipoId(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:ring-2 focus:ring-purple-500 cursor-pointer"
                >
                  {cableTipos.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre_id} ({t.propiedades?.fibras || 12} Fibras / {t.propiedades?.looses || 1} Tubos)
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Reserva en Metros */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-semibold text-slate-300 block mb-1">
                  Reserva en Cada Extremo (m)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={reservaM}
                  onChange={(e) => setReservaM(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:ring-2 focus:ring-purple-500 font-mono"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-300 block mb-1">
                  Longitud Total Estimada
                </label>
                <div className="px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-md text-emerald-400 font-mono font-bold">
                  {totalLengthMeters} metros
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="border-t border-slate-800 pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleClose}
              disabled={submitting}
              className="border-slate-700 text-slate-300 hover:bg-slate-800"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={submitting || !selectedTipoId}
              className="bg-purple-600 hover:bg-purple-500 text-white gap-1.5"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Trazando Cable...</span>
                </>
              ) : (
                <>
                  <Cable className="w-3.5 h-3.5" />
                  <span>Confirmar Tendido</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
