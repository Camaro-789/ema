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
import { MapPin, Box, PlusCircle, Loader2 } from "lucide-react"

export const CreateElementModal: React.FC = () => {
  const {
    currentProject,
    creationCoords,
    creationCategory,
    closeCreationModal,
    refreshFeatures,
    features,
  } = useApp()

  const [tipos, setTipos] = useState<FtthTipoItem[]>([])
  const [selectedTipoId, setSelectedTipoId] = useState<number | null>(null)
  const [numero, setNumero] = useState<string>("")
  const [posteRefId, setPosteRefId] = useState<string>("")
  const [loadingTipos, setLoadingTipos] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const isOpen = creationCoords !== null && creationCategory !== null

  // Cargar plantillas disponibles para la categoría seleccionada
  useEffect(() => {
    if (!isOpen || !currentProject || !creationCategory) return

    const loadTipos = async () => {
      setLoadingTipos(true)
      setErrorMsg(null)
      try {
        const list = await api.getTipos(creationCategory, currentProject.id)
        setTipos(list)
        if (list.length > 0) {
          setSelectedTipoId(list[0].id)
        } else {
          setSelectedTipoId(null)
        }
      } catch (err) {
        console.error("Error al cargar plantillas:", err)
        setErrorMsg("No se pudieron cargar las plantillas del tipo.")
      } finally {
        setLoadingTipos(false)
      }
    }
    loadTipos()
  }, [isOpen, currentProject, creationCategory])

  // Obtener lista de postes para asociar si es una caja
  const availablePostes = features.filter((f) => f.properties.categoria === "poste")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentProject || !creationCoords || !creationCategory || !selectedTipoId) return

    setIsSubmitting(true)
    setErrorMsg(null)

    try {
      await api.createElemento({
        proyecto_id: currentProject.id,
        tipo_id: selectedTipoId,
        categoria: creationCategory,
        lat: creationCoords.lat,
        lon: creationCoords.lon,
        poste_ref_id: posteRefId ? Number(posteRefId) : undefined,
        propiedades_instancia: numero ? { numero: Number(numero) || numero } : {},
      })

      await refreshFeatures()
      closeCreationModal()
      setNumero("")
      setPosteRefId("")
    } catch (err) {
      setErrorMsg((err as Error).message)
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isOpen) return null

  const isBox = creationCategory === "cajanap" || creationCategory === "manga" || creationCategory === "mufa"

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeCreationModal()}>
      <DialogContent className="sm:max-w-md bg-slate-900 border-slate-800 text-slate-100">
        <form onSubmit={handleSubmit}>
          <DialogHeader className="border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-md bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
                {isBox ? <Box className="w-4 h-4" /> : <MapPin className="w-4 h-4" />}
              </div>
              <div>
                <DialogTitle className="text-white text-base">
                  Crear Nuevo {creationCategory.toUpperCase()}
                </DialogTitle>
                <p className="text-xs text-slate-400 mt-0.5 font-mono">
                  Coord: {creationCoords.lat.toFixed(6)}, {creationCoords.lon.toFixed(6)}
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

            {/* Plantilla / Tipo */}
            <div>
              <label className="font-semibold text-slate-300 block mb-1">
                Plantilla / Tipo de Hardware
              </label>
              {loadingTipos ? (
                <div className="flex items-center gap-2 text-slate-400 py-2">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                  <span>Cargando catálogo...</span>
                </div>
              ) : tipos.length === 0 ? (
                <div className="text-amber-400 p-2 rounded bg-amber-950/30 border border-amber-500/20">
                  No existen plantillas creadas para «{creationCategory}». Crea una en el catálogo de tipos.
                </div>
              ) : (
                <select
                  value={selectedTipoId ?? ""}
                  onChange={(e) => setSelectedTipoId(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  {tipos.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre_id} {t.propiedades?.material ? `(${t.propiedades.material})` : ""}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Número / Identificador */}
            <div>
              <label className="font-semibold text-slate-300 block mb-1">
                Número o Código Visible
              </label>
              <input
                type="text"
                placeholder="Ej: 159 o NAP-04"
                value={numero}
                onChange={(e) => setNumero(e.target.value)}
                className="w-full px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Si es caja, poste de referencia */}
            {isBox && (
              <div>
                <label className="font-semibold text-slate-300 block mb-1">
                  Poste de Montaje / Anclaje (Opcional)
                </label>
                <select
                  value={posteRefId}
                  onChange={(e) => setPosteRefId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="">-- Sin poste asignado (cámara o pared) --</option>
                  {availablePostes.map((p) => (
                    <option key={p.properties.id} value={p.properties.id}>
                      Poste #{p.properties.numero || p.properties.id} ({p.properties.tipo_nombre || "Poste"})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <DialogFooter className="border-t border-slate-800 pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={closeCreationModal}
              disabled={isSubmitting}
              className="border-slate-700 text-slate-300 hover:bg-slate-800"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSubmitting || !selectedTipoId}
              className="bg-blue-600 hover:bg-blue-500 text-white gap-1.5"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Guardando...</span>
                </>
              ) : (
                <>
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Crear Elemento</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
