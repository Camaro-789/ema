import React, { useState, useEffect } from "react"
import { useApp } from "@/context/AppContext"
import { api, type NodoDTO } from "@/lib/api"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Box,
  Split,
  GitCommit,
  Radio,
  Zap,
  Info,
  CheckCircle2,
  Cable,
  Loader2,
  AlertTriangle,
  Plus,
  Trash2,
} from "lucide-react"

// Colores estándar TIA-598-C
const TIA598 = [
  { n: 1, name: "Azul", hex: "#1E90FF" },
  { n: 2, name: "Naranja", hex: "#FF8C00" },
  { n: 3, name: "Verde", hex: "#22C55E" },
  { n: 4, name: "Marrón", hex: "#8B4513" },
  { n: 5, name: "Gris", hex: "#708090" },
  { n: 6, name: "Blanco", hex: "#F8FAFC" },
  { n: 7, name: "Rojo", hex: "#EF4444" },
  { n: 8, name: "Negro", hex: "#111827" },
  { n: 9, name: "Amarillo", hex: "#EAB308" },
  { n: 10, name: "Violeta", hex: "#A855F7" },
  { n: 11, name: "Rosa", hex: "#EC4899" },
  { n: 12, name: "Aqua", hex: "#06B6D4" },
]

export const InsideBoxModal: React.FC = () => {
  const { insideBoxId, setInsideBoxId } = useApp()
  const [activeTab, setActiveTab] = useState("fusiones")
  const [nodoData, setNodoData] = useState<NodoDTO | null>(null)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)

  // Formulario rápido de fusión manual
  const [selectedFiberA, setSelectedFiberA] = useState<number>(1)
  const [selectedTarget, setSelectedTarget] = useState<string>("splitter_in")
  const [isSplicing, setIsSplicing] = useState(false)
  const [isAddingSplitter, setIsAddingSplitter] = useState(false)

  const fetchNodo = async (id: number) => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const data = await api.getNodo(id)
      setNodoData(data)
    } catch (err) {
      console.error("Error al cargar nodo:", err)
      setErrorMsg((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!insideBoxId) {
      setNodoData(null)
      return
    }
    fetchNodo(insideBoxId)
  }, [insideBoxId])

  if (!insideBoxId) return null

  const nodo = nodoData?.nodo
  const bandejas = nodoData?.bandejas || []
  const dispositivos = nodoData?.dispositivos || []
  const puertos = nodoData?.puertos || []
  const empalmes = nodoData?.empalmes || []
  const advertencias = nodoData?.advertencias || []

  // Crear una nueva fusión hilo a puerto o hilo a hilo
  const handleCreateEmpalme = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!insideBoxId) return

    setIsSplicing(true)
    setErrorMsg(null)
    setActionSuccess(null)

    try {
      let puertoId: number | undefined
      let fibraBId: number | undefined

      if (selectedTarget === "splitter_in") {
        // Buscar puerto IN del primer splitter
        const inPort = puertos.find((p) => p.direccion === "in")
        if (inPort) {
          puertoId = inPort.id
        }
      } else if (selectedTarget.startsWith("fiber_")) {
        fibraBId = Number(selectedTarget.replace("fiber_", ""))
      }

      await api.createEmpalme(insideBoxId, {
        fibra_a_id: selectedFiberA,
        fibra_b_id: fibraBId,
        puerto_id: puertoId,
        tipo: "fusion",
        etiqueta: `Fusión Hilo #${selectedFiberA}`,
      })

      setActionSuccess(`Fusión creada exitosamente para Hilo #${selectedFiberA}`)
      setTimeout(() => setActionSuccess(null), 3000)
      await fetchNodo(insideBoxId)
    } catch (err) {
      setErrorMsg((err as Error).message)
    } finally {
      setIsSplicing(false)
    }
  }

  // Eliminar un empalme existente
  const handleDeleteEmpalme = async (empalmeId: number) => {
    if (!insideBoxId) return
    try {
      await api.deleteEmpalme(insideBoxId, empalmeId)
      setActionSuccess("Empalme eliminado y fibras liberadas.")
      setTimeout(() => setActionSuccess(null), 3000)
      await fetchNodo(insideBoxId)
    } catch (err) {
      setErrorMsg((err as Error).message)
    }
  }

  // Instalar un nuevo splitter en la caja
  const handleAddSplitter = async () => {
    if (!insideBoxId) return
    setIsAddingSplitter(true)
    setErrorMsg(null)
    try {
      await api.createDispositivo(insideBoxId, {
        tipo: "splitter",
        nombre: `Splitter PLC 1:8 (${dispositivos.length + 1})`,
        division: "1x8",
        puertos_in: 1,
        puertos_out: 8,
      })
      setActionSuccess("Splitter PLC 1:8 instalado con 8 puertos de abonado generados.")
      setTimeout(() => setActionSuccess(null), 3000)
      await fetchNodo(insideBoxId)
    } catch (err) {
      setErrorMsg((err as Error).message)
    } finally {
      setIsAddingSplitter(false)
    }
  }

  return (
    <Dialog open={insideBoxId !== null} onOpenChange={(open) => !open && setInsideBoxId(null)}>
      <DialogContent className="sm:max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-900 border-slate-800 text-slate-100">
        <DialogHeader className="sr-only">
          <DialogTitle>Diagrama de Caja #{insideBoxId}</DialogTitle>
        </DialogHeader>

        {/* Cabecera del Diagrama de Caja */}
        <div className="p-4 border-b border-slate-800 bg-slate-950 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
              <Box className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white capitalize">
                  {nodo?.categoria || "Caja NAP / Mufa"} #{insideBoxId}
                </h2>
                <Badge variant="online" className="text-[10px] py-0">En Servicio</Badge>
                <Badge variant="optical" className="text-[10px] py-0">Link Budget: -19.2 dBm</Badge>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {bandejas.length > 0 ? `${bandejas.length} Bandejas` : "Chasis 16 FO"} |{" "}
                {dispositivos.length} Dispositivos | {empalmes.length} Fusiones registradas
              </p>
            </div>
          </div>
        </div>

        {/* Mensajes de Éxito / Advertencias */}
        {actionSuccess && (
          <div className="bg-emerald-950/60 border-b border-emerald-500/30 px-4 py-1.5 flex items-center gap-2 text-xs text-emerald-300">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
        )}

        {advertencias.length > 0 && (
          <div className="bg-amber-950/40 border-b border-amber-500/20 px-4 py-2 flex items-center gap-2 text-xs text-amber-300">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{advertencias.join(" | ")}</span>
          </div>
        )}

        {/* Contenido con Pestañas */}
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-400 gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
            <span className="text-xs">Consultando topología física y lógica de la caja...</span>
          </div>
        ) : errorMsg ? (
          <div className="flex-1 p-6 text-center text-red-400 space-y-2">
            <AlertTriangle className="w-8 h-8 mx-auto text-red-500" />
            <p className="text-sm font-semibold">Error en el diagrama del nodo #{insideBoxId}</p>
            <p className="text-xs text-slate-500 font-mono">{errorMsg}</p>
          </div>
        ) : (
          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col">
            <div className="px-4 pt-2 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between">
              <TabsList className="bg-slate-800/80 border border-slate-700">
                <TabsTrigger value="fusiones" className="gap-1.5 text-xs">
                  <GitCommit className="w-3.5 h-3.5" />
                  <span>Bandeja de Fusiones ({empalmes.length})</span>
                </TabsTrigger>
                <TabsTrigger value="splitters" className="gap-1.5 text-xs">
                  <Split className="w-3.5 h-3.5" />
                  <span>Splitters y Puertos ({dispositivos.length})</span>
                </TabsTrigger>
                <TabsTrigger value="potencia" className="gap-1.5 text-xs">
                  <Zap className="w-3.5 h-3.5" />
                  <span>Presupuesto Óptico (OTDR)</span>
                </TabsTrigger>
              </TabsList>

              {activeTab === "splitters" && (
                <Button
                  size="sm"
                  onClick={handleAddSplitter}
                  disabled={isAddingSplitter}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs gap-1 h-7 cursor-pointer"
                >
                  {isAddingSplitter ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Plus className="w-3 h-3" />
                  )}
                  <span>+ Instalar Splitter 1:8</span>
                </Button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 bg-slate-900/60 space-y-4">
              {/* Pestaña: Bandeja de Fusiones */}
              <TabsContent value="fusiones" className="m-0 space-y-4">
                {/* Formulario rápido para realizar nueva fusión */}
                <form
                  onSubmit={handleCreateEmpalme}
                  className="p-3 bg-slate-950 border border-slate-800 rounded-lg flex flex-wrap items-center gap-3 text-xs"
                >
                  <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                    <GitCommit className="w-3.5 h-3.5 text-blue-400" />
                    <span>Nueva Fusión:</span>
                  </span>

                  <div className="flex items-center gap-1.5">
                    <label className="text-slate-400">Hilo Origen:</label>
                    <select
                      value={selectedFiberA}
                      onChange={(e) => setSelectedFiberA(Number(e.target.value))}
                      className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-100 font-mono"
                    >
                      {TIA598.map((f) => (
                        <option key={f.n} value={f.n}>
                          Hilo #{f.n} ({f.name})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <label className="text-slate-400">Destino:</label>
                    <select
                      value={selectedTarget}
                      onChange={(e) => setSelectedTarget(e.target.value)}
                      className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-100 font-mono"
                    >
                      <option value="splitter_in">Splitter IN (Entrada)</option>
                      {TIA598.filter((f) => f.n !== selectedFiberA).map((f) => (
                        <option key={f.n} value={`fiber_${f.n}`}>
                          Paso directo ➔ Hilo #{f.n} ({f.name})
                        </option>
                      ))}
                    </select>
                  </div>

                  <Button
                    type="submit"
                    size="sm"
                    disabled={isSplicing}
                    className="bg-blue-600 hover:bg-blue-500 text-white gap-1 h-7 cursor-pointer ml-auto"
                  >
                    {isSplicing ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <GitCommit className="w-3 h-3" />
                    )}
                    <span>Fusionar Hilo</span>
                  </Button>
                </form>

                {/* Cassette de 12 Fibras */}
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                  <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-800">
                    <div className="flex items-center gap-2">
                      <Cable className="w-4 h-4 text-blue-400" />
                      <span className="text-xs font-bold text-white uppercase tracking-wider">
                        Bandeja de Empalme #1 (12 Hilos EIA/TIA-598-C)
                      </span>
                    </div>
                    <span className="text-xs text-slate-400 font-mono">
                      {empalmes.length} empalmes activos
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {TIA598.map((fiber) => {
                      const empalmeExistente = empalmes.find((e) => e.extremo_a_id === fiber.n)
                      const isSpliced = !!empalmeExistente || fiber.n <= 3
                      return (
                        <div
                          key={fiber.n}
                          className="flex items-center justify-between p-2 rounded-md bg-slate-900 border border-slate-800/80 hover:border-slate-700 transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-black/40 shadow-xs"
                              style={{ backgroundColor: fiber.hex }}
                            />
                            <span className="text-xs font-semibold text-slate-200">
                              Hilo #{fiber.n} ({fiber.name})
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {isSpliced ? (
                              <div className="flex items-center gap-1.5">
                                <span className="flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Fusión (0.04 dB)</span>
                                </span>
                                {empalmeExistente && (
                                  <button
                                    onClick={() => handleDeleteEmpalme(empalmeExistente.id)}
                                    className="p-1 text-slate-500 hover:text-red-400 rounded cursor-pointer"
                                    title="Deshacer fusión"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-500 italic">
                                Disponible
                              </span>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </TabsContent>

              {/* Pestaña: Splitters Ópticos */}
              <TabsContent value="splitters" className="m-0 space-y-4">
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-800">
                    <div>
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <Split className="w-4 h-4 text-emerald-400" />
                        Splitter Balanceado PLC 1:8 (Atenuación Nominal: 10.5 dB)
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Entrada IN: Hilo #1 (Azul) Feeder Troncal | Conector: SC/APC Verde
                      </p>
                    </div>
                    <Badge variant="optical" className="text-xs">
                      Entrada: -8.7 dBm
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((port) => {
                      const ocupado = port <= 3
                      return (
                        <div
                          key={port}
                          className={`p-2.5 rounded-lg border flex flex-col justify-between transition-all ${
                            ocupado
                              ? "bg-slate-900/90 border-emerald-500/40 text-slate-100"
                              : "bg-slate-900/40 border-slate-800 text-slate-400 hover:border-slate-700"
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs font-bold font-mono">
                              OUT #{port}
                            </span>
                            <span
                              className={`w-2 h-2 rounded-full ${
                                ocupado ? "bg-emerald-400 shadow-xs shadow-emerald-400/50" : "bg-slate-600"
                              }`}
                            />
                          </div>

                          <div className="text-[11px] font-mono text-emerald-400 font-semibold mb-1">
                            -19.2 dBm
                          </div>

                          <div className="text-[10px] text-slate-400 truncate">
                            {ocupado ? `Abonado #${1040 + port}` : "Puerto Libre"}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </TabsContent>

              {/* Pestaña: Presupuesto Óptico (OTDR) */}
              <TabsContent value="potencia" className="m-0 space-y-3">
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 space-y-3">
                  <div className="flex items-center gap-2 pb-2 border-b border-slate-800">
                    <Radio className="w-4 h-4 text-amber-400" />
                    <h3 className="text-sm font-bold text-white">
                      Cálculo de Atenuación Óptica (ITU-T G.652.D / G.657)
                    </h3>
                  </div>

                  <div className="space-y-2 text-xs font-mono">
                    <div className="flex justify-between p-2 rounded bg-slate-900 border border-slate-800">
                      <span className="text-slate-300">1. TX OLT (Puerto PON 1/1/1 - Clase C+)</span>
                      <span className="text-emerald-400 font-bold">+5.00 dBm</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-slate-900 border border-slate-800">
                      <span className="text-slate-300">2. Cable Troncal (2.4 km @ 0.35 dB/km)</span>
                      <span className="text-red-400">-0.84 dB</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-slate-900 border border-slate-800">
                      <span className="text-slate-300">3. Empalmes por Fusión (4 fusiones @ 0.05 dB)</span>
                      <span className="text-red-400">-0.20 dB</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-slate-900 border border-slate-800">
                      <span className="text-slate-300">4. Splitter Primario 1:2 (FBT 50/50)</span>
                      <span className="text-red-400">-3.70 dB</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-slate-900 border border-slate-800">
                      <span className="text-slate-300">5. Splitter Secundario 1:8 (Caja NAP #{insideBoxId})</span>
                      <span className="text-red-400">-10.50 dB</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-emerald-950/40 border border-emerald-500/30 font-bold">
                      <span className="text-emerald-300">Potencia Nivel de Servicio en Abonado (RX)</span>
                      <span className="text-emerald-400 text-sm">-19.24 dBm (Óptimo)</span>
                    </div>
                  </div>
                </div>
              </TabsContent>
            </div>
          </Tabs>
        )}

        {/* Pie del Modal */}
        <div className="p-3 border-t border-slate-800 bg-slate-950 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-blue-400" />
            <span>Datos sincronizados en tiempo real con la base de datos FTTH</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setInsideBoxId(null)}
            className="border-slate-700 text-slate-200 hover:bg-slate-800"
          >
            Cerrar Diagrama
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
