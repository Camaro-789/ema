/**
 * HerramientasRedIsland.tsx — Acceso "Herramientas de red" en el rail izquierdo.
 *
 * Vive dentro de la barra lateral (`#herramientas-red-mount`) y usa el mismo
 * motor del rail que Tipos/Personalización/Capas: `.oz-rail-item`,
 * `.oz-rail-trigger`, tooltip `.oz-simple-tooltip` y flyout `.oz-flyout-panel`
 * controlado por `ui-sidebar.js`. Al pulsar una opción:
 *
 *   1. Medir distancia → medición en línea (cursor de marcado, un punto por
 *      clic, distancia acumulada y total junto al cursor).
 *   2. Informe de área → encierra un área tipo Google Earth; al finalizar se
 *      abre la ventana "Informe" con los elementos contenidos/interceptados.
 *
 * Isla Strangler: no toca el motor del mapa, se engancha a `window.map` y
 * conserva intactos los contratos globales (`FTTHMapa`, `ShadcnIslands`, ...).
 */
import React, { useCallback, useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { FileText, MapPin, Ruler, Shapes, Upload, Wrench } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ToolPopup } from "@/components/ui/tool-popup"
import { InformeModal } from "@/components/informe/InformeModal"
import { formatearArea, formatearDistancia, type InformePolygon, type LngLat } from "@/lib/informe/geo"
import { cargarDatasetProyecto, leerProyectoActivo, type ProyectoInforme } from "@/lib/informe/dataset"
import { construirDatasetDemo, MOCK_INFORME_POLIGONO } from "@/lib/informe/mock"
import { datasetInformeVacio, type InformeDataset } from "@/lib/informe/types"
import {
  dibujarPoligonoEstatico,
  encuadrarEnCoordenadas,
  iniciarMedicion,
  iniciarPoligono,
  limpiarDibujo,
  obtenerMapa,
  type ControlHerramienta,
  type HerramientaRed,
} from "@/lib/informe/map-draw"

interface EstadoInforme {
  poligono: InformePolygon | null
  dataset: InformeDataset
  esDemo: boolean
}

function avisar(texto: string, tipo: "info" | "error" | "success" = "info"): void {
  const win = window as any
  if (win.FTTHTipos && typeof win.FTTHTipos.showToast === "function") {
    win.FTTHTipos.showToast(texto, tipo)
  } else {
    console.warn("[HerramientasRed]", texto)
  }
}

export const HerramientasRedIsland: React.FC = () => {
  const [herramienta, setHerramienta] = useState<HerramientaRed>("ninguna")
  const [medida, setMedida] = useState<{ totalM: number; puntos: number }>({ totalM: 0, puntos: 0 })
  const [medicionFinal, setMedicionFinal] = useState<{ totalM: number; puntos: number } | null>(null)
  const [poligonoEnCurso, setPoligonoEnCurso] = useState<{ puntos: number; areaM2: number }>({
    puntos: 0,
    areaM2: 0,
  })
  const [informeZona, setInformeZona] = useState<{
    poligono: InformePolygon
    areaM2: number
    puntos: number
  } | null>(null)
  const [informe, setInforme] = useState<EstadoInforme | null>(null)
  const [cargando, setCargando] = useState(false)
  const [proyecto, setProyecto] = useState<ProyectoInforme>(() => leerProyectoActivo())

  const controlRef = useRef<ControlHerramienta | null>(null)
  const informeRef = useRef<EstadoInforme | null>(null)

  useEffect(() => {
    informeRef.current = informe
  }, [informe])

  // Si el usuario elige un objeto para colocar, se suelta la herramienta para
  // no robarle los clics al motor de colocación.
  useEffect(() => {
    const onSeleccion = (evento: Event) => {
      const categoria = (evento as CustomEvent<{ categoria?: string | null }>).detail?.categoria
      if (!categoria) return
      const control = controlRef.current
      controlRef.current = null
      if (control) control.cancelar()
      limpiarDibujo(obtenerMapa())
      setHerramienta("ninguna")
      setMedida({ totalM: 0, puntos: 0 })
      setMedicionFinal(null)
      setPoligonoEnCurso({ puntos: 0, areaM2: 0 })
      setInformeZona(null)
    }
    document.addEventListener("ftth:objeto-seleccionado", onSeleccion)
    return () => document.removeEventListener("ftth:objeto-seleccionado", onSeleccion)
  }, [])

  useEffect(() => {
    return () => {
      const control = controlRef.current
      controlRef.current = null
      if (control) control.cancelar()
      limpiarDibujo(obtenerMapa())
    }
  }, [])

  /** Consulta el área contra el proyecto activo (bbox en servidor + filtro fino). */
  const cargarInforme = useCallback(async (poligono: InformePolygon, esDemo: boolean) => {
    if (esDemo) {
      setProyecto(leerProyectoActivo())
      setInforme({ poligono, dataset: construirDatasetDemo(), esDemo: true })
      return
    }
    const actual = leerProyectoActivo()
    setProyecto(actual)
    // La ventana debe aparecer INMEDIATAMENTE al finalizar el trazado: se abre
    // con el dataset vacío y el velo de carga mientras llega la consulta.
    setInforme({ poligono, dataset: datasetInformeVacio(), esDemo: false })
    if (!actual.id) {
      avisar("Selecciona un proyecto antes de generar el informe", "error")
      setInforme(null)
      return
    }
    setCargando(true)
    try {
      const dataset = await cargarDatasetProyecto(actual.id, poligono, actual.nombre)
      setInforme({ poligono, dataset, esDemo: false })
    } catch (err) {
      avisar(`No se pudo consultar el área: ${(err as Error).message}`, "error")
    } finally {
      setCargando(false)
    }
  }, [])

  const recargarInforme = useCallback(() => {
    const actual = informeRef.current
    if (!actual || !actual.poligono) {
      avisar("Dibuja un área para volver a consultar", "info")
      return
    }
    if (actual.esDemo) {
      setInforme({ ...actual, dataset: construirDatasetDemo() })
      return
    }
    void cargarInforme(actual.poligono, false)
  }, [cargarInforme])

  const limpiarPoligono = useCallback(() => {
    const control = controlRef.current
    controlRef.current = null
    if (control) control.limpiar()
    limpiarDibujo(obtenerMapa())
    setPoligonoEnCurso({ puntos: 0, areaM2: 0 })
    setInformeZona(null)
    setHerramienta("ninguna")
    setInforme((prev) => (prev ? { ...prev, poligono: null } : prev))
  }, [])

  const cerrarMedicion = useCallback(() => {
    const control = controlRef.current
    controlRef.current = null
    if (control) control.limpiar()
    limpiarDibujo(obtenerMapa())
    setHerramienta("ninguna")
    setMedida({ totalM: 0, puntos: 0 })
    setMedicionFinal(null)
  }, [])

  const activarMedicion = useCallback(() => {
    const map = obtenerMapa()
    if (!map) {
      avisar("El mapa aún no está listo", "error")
      return
    }
    const win = window as any
    if (win.FTTHMapa && typeof win.FTTHMapa.desactivarModoColocacion === "function") {
      win.FTTHMapa.desactivarModoColocacion()
    }
    if (controlRef.current) {
      controlRef.current.cancelar()
      controlRef.current = null
    }
    limpiarDibujo(map)
    setInformeZona(null)
    setPoligonoEnCurso({ puntos: 0, areaM2: 0 })
    setMedicionFinal(null)
    setHerramienta("medir")
    setMedida({ totalM: 0, puntos: 0 })
    controlRef.current = iniciarMedicion(map, {
      onCambio: (totalM, puntos) => setMedida({ totalM, puntos }),
      onFinalizar: (totalM, puntos) => {
        controlRef.current = null
        setHerramienta("ninguna")
        setMedida({ totalM, puntos })
        setMedicionFinal({ totalM, puntos })
      },
      onCancelar: () => {
        setHerramienta("ninguna")
        setMedida({ totalM: 0, puntos: 0 })
        setMedicionFinal(null)
      },
    })
  }, [])

  const activarPoligono = useCallback(() => {
    const map = obtenerMapa()
    if (!map) {
      avisar("El mapa aún no está listo", "error")
      return
    }
    const win = window as any
    if (win.FTTHMapa && typeof win.FTTHMapa.desactivarModoColocacion === "function") {
      win.FTTHMapa.desactivarModoColocacion()
    }
    if (controlRef.current) {
      controlRef.current.cancelar()
      controlRef.current = null
    }
    limpiarDibujo(map)
    setMedicionFinal(null)
    setMedida({ totalM: 0, puntos: 0 })
    setInformeZona(null)
    setHerramienta("poligono")
    setPoligonoEnCurso({ puntos: 0, areaM2: 0 })
    controlRef.current = iniciarPoligono(map, {
      onProgreso: (puntos, areaM2) => setPoligonoEnCurso({ puntos, areaM2 }),
      onFinalizar: (poligono, areaM2, puntos) => {
        controlRef.current = null
        setHerramienta("ninguna")
        setPoligonoEnCurso({ puntos, areaM2 })
        setInformeZona({ poligono, areaM2, puntos })
      },
      onCancelar: () => {
        setHerramienta("ninguna")
        setPoligonoEnCurso({ puntos: 0, areaM2: 0 })
        setInformeZona(null)
      },
    })
  }, [])

  const alPulsarMedir = useCallback(() => {
    if (herramienta === "medir") {
      cerrarMedicion()
      return
    }
    activarMedicion()
  }, [herramienta, activarMedicion, cerrarMedicion])

  const alPulsarInforme = useCallback(() => {
    if (herramienta === "poligono") {
      limpiarPoligono()
      return
    }
    activarPoligono()
  }, [herramienta, activarPoligono, limpiarPoligono])

  // API pública del puente (eventos): abrir con polígono, demo y cerrar.
  useEffect(() => {
    const abrir = (evento: Event) => {
      const detalle = (evento as CustomEvent).detail || {}
      const map = obtenerMapa()
      if (detalle.demo) {
        if (map) {
          dibujarPoligonoEstatico(map, MOCK_INFORME_POLIGONO)
          encuadrarEnCoordenadas(map, MOCK_INFORME_POLIGONO.coordinates[0] as LngLat[])
        }
        void cargarInforme(MOCK_INFORME_POLIGONO, true)
        return
      }
      const poligono = detalle.poligono as InformePolygon | undefined
      if (!poligono) return
      if (map) dibujarPoligonoEstatico(map, poligono)
      void cargarInforme(poligono, false)
    }
    const cerrar = () => setInforme(null)
    window.addEventListener("ftth:informe-abrir", abrir)
    window.addEventListener("ftth:informe-cerrar", cerrar)
    return () => {
      window.removeEventListener("ftth:informe-abrir", abrir)
      window.removeEventListener("ftth:informe-cerrar", cerrar)
    }
  }, [cargarInforme])

  // Cambio de proyecto: sincroniza el nombre y re-consulta el polígono activo.
  useEffect(() => {
    const sync = () => {
      setProyecto(leerProyectoActivo())
      const actual = informeRef.current
      if (actual && actual.poligono && !actual.esDemo) {
        void cargarInforme(actual.poligono, false)
      }
    }
    document.addEventListener("project-changed", sync)
    window.addEventListener("ftth:auth-user", sync)
    return () => {
      document.removeEventListener("project-changed", sync)
      window.removeEventListener("ftth:auth-user", sync)
    }
  }, [cargarInforme])

  const cambiarProyecto = useCallback(() => {
    const trigger = document.querySelector('#project-manager-mount [role="combobox"]') as HTMLElement | null
    if (trigger) trigger.click()
    else avisar("Usa el selector de proyecto de la barra superior", "info")
  }, [])

  const portalDestino =
    typeof document === "undefined"
      ? null
      : document.getElementById("shadcn-portal-root") || document.body

  const activoMedir = herramienta === "medir"
  const activoInforme = herramienta === "poligono"
  const activo = activoMedir || activoInforme
  const tooltipMedida =
    activoMedir && medida.puntos > 0 ? ` · ${formatearDistancia(medida.totalM)}` : ""
  const tooltipArea =
    activoInforme && poligonoEnCurso.puntos > 0
      ? ` · ${poligonoEnCurso.puntos} vértices`
      : ""

  useEffect(() => {
    ;(window as any).FTTHSidebar?.refresh?.()
  }, [activo])

  // Con la herramienta inactiva (resultado final visible), Escape cierra la
  // ventana flotante y limpia el dibujo. Mientras está activa, Escape lo
  // gestiona map-draw.ts para retroceder el último punto/vértice.
  useEffect(() => {
    const onKey = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape") return
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return
      if (controlRef.current?.activa()) return
      if (medicionFinal) {
        evento.preventDefault()
        cerrarMedicion()
      } else if (informeZona) {
        evento.preventDefault()
        limpiarPoligono()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [medicionFinal, informeZona, cerrarMedicion, limpiarPoligono])

  const popupMedicionAbierto = !informe && (activoMedir || Boolean(medicionFinal))
  const datosMedicion = medicionFinal || medida
  const esMedicionFinal = Boolean(medicionFinal)
  const popupZonaAbierto = !informe && (activoInforme || Boolean(informeZona))
  const esZonaFinal = Boolean(informeZona)

  return (
    <>
      <div
        className="oz-rail-item oz-has-flyout"
        id="btn-menu-herramientas"
        data-rail="herramientas"
        data-rail-flyout="herramientas"
        data-rail-activo={activo ? "true" : "false"}
        title="Herramientas de red"
      >
        <button
          type="button"
          className="oz-rail-trigger"
          aria-label="Herramientas de red"
          aria-haspopup="true"
          aria-expanded="false"
          aria-controls="flyout-herramientas"
          title="Herramientas de red"
        >
          <Wrench aria-hidden="true" strokeWidth={2} />
        </button>
        <span className="oz-simple-tooltip" aria-hidden="true">Herramientas de red</span>

        <div
          className="oz-flyout-panel rail-flyout-herramientas"
          id="flyout-herramientas"
          role="group"
          aria-label="Herramientas de red"
        >
          <div className="oz-flyout-header">Herramientas de red</div>
          <div className="oz-flyout-list">
            <button
              type="button"
              data-rail-tool="medir"
              aria-pressed={activoMedir}
              title={`Medir distancia en línea (clic: punto · doble clic/Enter: terminar · Esc: deshacer último punto)${tooltipMedida}`}
              onClick={alPulsarMedir}
              className={`oz-flyout-link${activoMedir ? " activo" : ""}`}
            >
              <span className="oz-icon">
                <Ruler aria-hidden="true" />
              </span>
              <span className="oz-label">{activoMedir ? "Detener medición" : "Medir distancia"}</span>
              {activoMedir && (
                <span className="ml-auto pl-2 text-[10px] font-normal text-[#0085c8]">
                  {medida.puntos > 0 ? formatearDistancia(medida.totalM) : "activo"}
                </span>
              )}
            </button>
            <button
              type="button"
              data-rail-tool="informe"
              aria-pressed={activoInforme}
              title={`Generar área de informe (clic: vértice · doble clic/Enter: cerrar · Esc: deshacer último vértice)${tooltipArea}`}
              onClick={alPulsarInforme}
              className={`oz-flyout-link${activoInforme ? " activo" : ""}`}
            >
              <span className="oz-icon">
                <Shapes aria-hidden="true" />
              </span>
              <span className="oz-label">{activoInforme ? "Detener área" : "Informe de área"}</span>
              {activoInforme && (
                <span className="ml-auto pl-2 text-[10px] font-normal text-[#0085c8]">
                  {poligonoEnCurso.puntos > 0 ? `${poligonoEnCurso.puntos} vért.` : "activo"}
                </span>
              )}
            </button>
            <button
              type="button"
              data-rail-tool="importar-red"
              title="Importar un archivo y guardar sus elementos en la red del proyecto"
              onClick={() => {
                const w = window as any
                w.FTTHSidebar?.closeFlyouts?.()
                w.ShadcnIslands?.openImportarRed?.()
              }}
              className="oz-flyout-link"
            >
              <span className="oz-icon">
                <Upload aria-hidden="true" />
              </span>
              <span className="oz-label">Importar a red</span>
            </button>
          </div>
        </div>
      </div>

      {popupMedicionAbierto && portalDestino &&
        createPortal(
          <ToolPopup
            shell="medicion-window"
            icon={<Ruler className="w-3.5 h-3.5" />}
            eyebrow={esMedicionFinal ? "Medición finalizada" : "Herramienta activa · Medición"}
            title="Medición de distancia"
            statusBadge={
              <span
                className={`px-1.5 py-0.5 text-[9.5px] font-bold uppercase border shrink-0 ${
                  esMedicionFinal
                    ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/30"
                    : "bg-cyan-500/20 text-cyan-200 border-cyan-400/30"
                }`}
              >
                {esMedicionFinal ? "Finalizada" : "Activa"}
              </span>
            }
            onClose={cerrarMedicion}
            closeTitle="Cerrar y limpiar medición (Esc)"
            footer={
              esMedicionFinal ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={cerrarMedicion}
                  className="w-full h-8 text-[10.5px] font-bold uppercase"
                >
                  Cerrar y limpiar
                </Button>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-action="finalizar-medicion"
                    onClick={() => controlRef.current?.finalizar()}
                    disabled={datosMedicion.puntos < 2}
                    className="flex-1 h-8 text-[10.5px] font-bold uppercase"
                  >
                    Finalizar
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    data-action="cerrar-medicion"
                    onClick={cerrarMedicion}
                    className="flex-1 h-8 text-[10.5px] font-bold uppercase"
                  >
                    Detener y limpiar
                  </Button>
                </>
              )
            }
          >
            <div className="flex items-end justify-between gap-3 border border-slate-200 bg-slate-50 px-2.5 py-2">
              <div className="min-w-0">
                <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                  Longitud acumulada
                </div>
                <div className="font-mono text-2xl font-bold text-slate-900 leading-tight">
                  {formatearDistancia(datosMedicion.totalM)}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                  Vértices
                </div>
                <div className="font-mono text-lg font-bold text-[#0085c8]">
                  {datosMedicion.puntos}
                </div>
              </div>
            </div>
            <div className="text-[10.5px] leading-relaxed text-slate-600 bg-slate-50 border border-slate-200 px-2.5 py-2">
              {esMedicionFinal
                ? "Trazado de medición finalizado. La polilínea permanece visible hasta cerrar esta ventana o iniciar otra herramienta."
                : "Haz clic en el mapa para agregar vértices. Enter o doble clic finaliza el trazado; Esc retrocede el último punto y, si no quedan puntos, cierra la herramienta."}
            </div>
          </ToolPopup>,
          portalDestino
        )}

      {popupZonaAbierto && portalDestino &&
        createPortal(
          esZonaFinal && informeZona ? (
            <ToolPopup
              shell="informe-zona-window"
              icon={<Shapes className="w-3.5 h-3.5" />}
              eyebrow="Informe técnico de zona"
              title="Zona delimitada"
              statusBadge={
                <span className="px-1.5 py-0.5 text-[9.5px] font-bold uppercase bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 shrink-0">
                  Polígono cerrado
                </span>
              }
              onClose={limpiarPoligono}
              closeTitle="Cerrar y limpiar zona (Esc)"
              footer={
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={limpiarPoligono}
                    className="h-8 text-[10.5px] font-bold uppercase"
                  >
                    Cerrar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    data-action="ver-informe-zona"
                    onClick={() => void cargarInforme(informeZona.poligono, false)}
                    className="flex-1 h-8 text-[10.5px] font-bold uppercase gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Ver informe de zona
                  </Button>
                </>
              }
            >
              <div className="border border-slate-200 bg-slate-50 px-2.5 py-2 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    Superficie estimada
                  </div>
                  <div className="font-mono text-2xl font-bold text-slate-900 leading-tight">
                    {formatearArea(informeZona.areaM2)}
                  </div>
                </div>
                <div className="text-[10px] text-right text-slate-500 leading-relaxed shrink-0">
                  <div>WGS84 · EPSG:4326</div>
                  <div>
                    <b className="text-slate-700">{informeZona.puntos}</b> vértices
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[10.5px] text-slate-600">
                <div className="border border-slate-200 bg-slate-50 px-2 py-1.5">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    Geometría
                  </div>
                  <div className="font-semibold text-slate-800">Polígono cerrado</div>
                </div>
                <div className="border border-slate-200 bg-slate-50 px-2 py-1.5">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    Método
                  </div>
                  <div className="font-semibold text-slate-800">Área geodésica</div>
                </div>
              </div>
              <div className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-slate-600 bg-slate-50 border border-slate-200 px-2.5 py-2">
                <MapPin className="w-3.5 h-3.5 text-[#0085c8] shrink-0 mt-0.5" />
                <span>
                  Polígono cerrado correctamente. El informe técnico cruza los elementos de red
                  contenidos e interceptados por la zona delimitada.
                </span>
              </div>
            </ToolPopup>
          ) : (
            <ToolPopup
              shell="zona-dibujo-window"
              icon={<Shapes className="w-3.5 h-3.5" />}
              eyebrow="Informe de área · Delimitación"
              title="Delimitando zona"
              statusBadge={
                <span className="px-1.5 py-0.5 text-[9.5px] font-bold uppercase bg-cyan-500/20 text-cyan-200 border border-cyan-400/30 shrink-0">
                  Activa
                </span>
              }
              onClose={limpiarPoligono}
              closeTitle="Cerrar y limpiar zona (Esc)"
              footer={
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={limpiarPoligono}
                    className="h-8 text-[10.5px] font-bold uppercase"
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    data-action="cerrar-poligono"
                    onClick={() => controlRef.current?.finalizar()}
                    disabled={poligonoEnCurso.puntos < 3}
                    className="flex-1 h-8 text-[10.5px] font-bold uppercase"
                  >
                    Cerrar polígono
                  </Button>
                </>
              }
            >
              <div className="border border-slate-200 bg-slate-50 px-2.5 py-2 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    Superficie acumulada
                  </div>
                  <div className="font-mono text-2xl font-bold text-slate-900 leading-tight">
                    {formatearArea(poligonoEnCurso.areaM2)}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    Vértices
                  </div>
                  <div className="font-mono text-lg font-bold text-[#0085c8]">
                    {poligonoEnCurso.puntos}
                  </div>
                </div>
              </div>
              <div className="text-[10.5px] leading-relaxed text-slate-600 bg-slate-50 border border-slate-200 px-2.5 py-2">
                Haz clic en el mapa para agregar vértices. Doble clic, Enter o clic en el primer
                vértice cierra el polígono; Esc retrocede el último vértice y, si no quedan
                vértices, cierra la herramienta.
              </div>
            </ToolPopup>
          ),
          portalDestino
        )}

      {informe && portalDestino &&
        createPortal(
          <InformeModal
            open
            onClose={() => setInforme(null)}
            poligono={informe.poligono}
            dataset={informe.dataset}
            proyectoId={proyecto.id}
            proyectoNombre={proyecto.nombre}
            esDemo={informe.esDemo}
            cargando={cargando}
            onRecargar={recargarInforme}
            onLimpiarPoligono={limpiarPoligono}
            onMedirDistancia={() => {
              setInforme(null)
              activarMedicion()
            }}
            onDibujarArea={() => {
              setInforme(null)
              activarPoligono()
            }}
            onResaltarConjunto={(coords) => encuadrarEnCoordenadas(obtenerMapa(), coords)}
            onCambiarProyecto={cambiarProyecto}
          />,
          portalDestino
        )}
    </>
  )
}

export default HerramientasRedIsland

