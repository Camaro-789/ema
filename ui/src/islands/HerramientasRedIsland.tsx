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
import { Ruler, Shapes, Wrench } from "lucide-react"
import { InformeModal } from "@/components/informe/InformeModal"
import { formatearDistancia, type InformePolygon, type LngLat } from "@/lib/informe/geo"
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
  const [poligonoEnCurso, setPoligonoEnCurso] = useState<{ puntos: number; areaM2: number }>({
    puntos: 0,
    areaM2: 0,
  })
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
      setHerramienta("ninguna")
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
    setHerramienta("ninguna")
    setInforme((prev) => (prev ? { ...prev, poligono: null } : prev))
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
    setHerramienta("medir")
    setMedida({ totalM: 0, puntos: 0 })
    controlRef.current = iniciarMedicion(map, {
      onCambio: (totalM, puntos) => setMedida({ totalM, puntos }),
      onFinalizar: () => setHerramienta("ninguna"),
      onCancelar: () => {
        setHerramienta("ninguna")
        setMedida({ totalM: 0, puntos: 0 })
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
    setHerramienta("poligono")
    setPoligonoEnCurso({ puntos: 0, areaM2: 0 })
    controlRef.current = iniciarPoligono(map, {
      onProgreso: (puntos, areaM2) => setPoligonoEnCurso({ puntos, areaM2 }),
      onFinalizar: (poligono) => {
        setHerramienta("ninguna")
        void cargarInforme(poligono, false)
      },
      onCancelar: () => {
        setHerramienta("ninguna")
        setPoligonoEnCurso({ puntos: 0, areaM2: 0 })
      },
    })
  }, [cargarInforme])

  const alPulsarMedir = useCallback(() => {
    if (herramienta === "medir") {
      const control = controlRef.current
      controlRef.current = null
      if (control) control.cancelar()
      setHerramienta("ninguna")
      setMedida({ totalM: 0, puntos: 0 })
      return
    }
    activarMedicion()
  }, [herramienta, activarMedicion])

  const alPulsarInforme = useCallback(() => {
    if (herramienta === "poligono") {
      const control = controlRef.current
      controlRef.current = null
      if (control) control.cancelar()
      setHerramienta("ninguna")
      setPoligonoEnCurso({ puntos: 0, areaM2: 0 })
      return
    }
    activarPoligono()
  }, [herramienta, activarPoligono])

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
              title={`Medir distancia en línea (clic: punto · doble clic/Enter: terminar · Esc: cancelar)${tooltipMedida}`}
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
              title={`Generar área de informe (clic: vértice · doble clic/Enter: cerrar · Esc: cancelar)${tooltipArea}`}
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
          </div>
        </div>
      </div>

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

