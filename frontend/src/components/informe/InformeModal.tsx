/**
 * InformeModal.tsx — Ventana "Informe" que se abre automáticamente al cerrar el
 * polígono del área.
 *
 * Regla clave: TODAS las pestañas muestran únicamente los elementos contenidos
 * o interceptados por el polígono activo (`filterFeaturesByPolygon`). Si una
 * pestaña no tiene elementos muestra contador 0 y la tabla vacía con mensaje
 * claro; nunca cae al catálogo global del proyecto.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ModalShell } from "@/components/ui/modal-shell"
import { cn } from "@/lib/utils"
import {
  centroidePoligono,
  filterFeaturesByPolygon,
  formatearArea,
  type InformeFeature,
  type InformePolygon,
  type LngLat,
} from "@/lib/informe/geo"
import { nombreArchivoInforme } from "@/lib/informe/dataset"
import { resumenDelFiltro } from "@/lib/informe/resumen"
import { INFORME_TABS, type InformeDataset, type InformeTabId } from "@/lib/informe/types"
import {
  IconCalculator as Calculator,
  IconChevronDown as ChevronDown,
  IconTarget as Crosshair,
  IconDownload as Download,
  IconFolderGit as FolderGit2,
  IconInfo as Info,
  IconMessage as MessageCircle,
  IconEdit as Pencil,
  IconRefresh as RefreshCw,
  IconRuler as Ruler,
  IconShapes as Shapes,
  IconDelete as Trash2,
  IconWrench as Wrench,
} from "@/lib/ui/icons"
import { InformeWindow } from "./InformeWindow"
import { InformeGrid } from "./InformeGrid"
import { ModificarAtributoModal } from "./ModificarAtributoModal"
import { COLUMNAS_BOOLEANAS, INFORM_COLUMNS } from "./columns"
import type { AccionesFila } from "./celdas"
import { useCanWrite } from "@/islands/useCanWrite"
import { appController } from "@/lib/app/appController"
import { appEvents } from "@/lib/events/appEvents"
import { legacy } from "@/lib/legacy/contracts"
import { getMap } from "@/lib/map/mapService"
import { showToast } from "@/lib/ui/toast"

export interface InformeModalProps {
  open: boolean
  onClose: () => void
  poligono: InformePolygon | null
  dataset: InformeDataset
  proyectoId: number | null
  proyectoNombre: string
  esDemo?: boolean
  cargando?: boolean
  onRecargar: () => void
  onLimpiarPoligono: () => void
  onMedirDistancia: () => void
  onDibujarArea: () => void
  onResaltarConjunto?: (coords: LngLat[]) => void
  onCambiarProyecto?: () => void
  mostrarSoporte?: boolean
  soporteHref?: string
}

function claveDeFila(fila: InformeFeature): string {
  const clave = fila?.properties?.__clave
  if (clave != null) return String(clave)
  return String(fila?.id ?? "")
}

function centroDeGeometria(geometry: { type?: string; coordinates?: unknown } | null | undefined): LngLat | null {
  if (!geometry || !Array.isArray(geometry.coordinates)) return null
  switch (geometry.type) {
    case "Point":
      return [Number(geometry.coordinates[0]), Number(geometry.coordinates[1])]
    case "LineString": {
      const pts = geometry.coordinates
      if (!pts.length) return null
      const p = pts[Math.floor(pts.length / 2)]
      return [Number(p[0]), Number(p[1])]
    }
    case "Polygon":
      return centroidePoligono({ type: "Polygon", coordinates: geometry.coordinates })
    case "MultiPolygon":
      return geometry.coordinates.length
        ? centroidePoligono({ type: "Polygon", coordinates: geometry.coordinates[0] })
        : null
    case "MultiLineString": {
      const primera = geometry.coordinates[0]
      if (!Array.isArray(primera) || !primera.length) return null
      const p = primera[Math.floor(primera.length / 2)]
      return [Number(p[0]), Number(p[1])]
    }
    default:
      return null
  }
}

function acumularCoordenadas(coords: unknown, salida: LngLat[]): void {
  if (!Array.isArray(coords)) return
  if (typeof coords[0] === "number" && typeof coords[1] === "number") {
    salida.push([Number(coords[0]), Number(coords[1])])
    return
  }
  for (const c of coords) acumularCoordenadas(c, salida)
}

function coordsDeFila(fila: InformeFeature): LngLat[] {
  const salida: LngLat[] = []
  acumularCoordenadas(fila?.geometry?.coordinates, salida)
  return salida
}

function csvEscape(valor: unknown): string {
  const texto = valor == null ? "" : String(valor)
  return /[";\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto
}

function valorCsv(colId: string, fila: InformeFeature): string {
  const valores = fila?.properties?.informe || {}
  if (colId === "colorFibra" || colId === "colorTubo") {
    const color = valores[colId]
    return color ? `${color.n} ${color.nombre}` : ""
  }
  if (COLUMNAS_BOOLEANAS.has(colId)) return valores[colId] ? "Sí" : "No"
  const valor = valores[colId]
  if (valor == null) return ""
  return String(valor)
}

function descargarArchivo(nombre: string, contenido: string, mime: string, conBom: boolean): void {
  const partes = conBom ? ["\ufeff", contenido] : [contenido]
  const blob = new Blob(partes, { type: mime })
  const url = URL.createObjectURL(blob)
  const enlace = document.createElement("a")
  enlace.href = url
  enlace.download = nombre
  document.body.appendChild(enlace)
  enlace.click()
  enlace.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export const InformeModal: React.FC<InformeModalProps> = ({
  open,
  onClose,
  poligono,
  dataset,
  proyectoId,
  proyectoNombre,
  esDemo = false,
  cargando = false,
  onRecargar,
  onLimpiarPoligono,
  onMedirDistancia,
  onDibujarArea,
  onResaltarConjunto,
  onCambiarProyecto,
  mostrarSoporte = true,
  soporteHref,
}) => {
  const puedeEscribir = useCanWrite()
  const [tab, setTab] = useState<InformeTabId>("general")
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set())
  const [confirmarEliminar, setConfirmarEliminar] = useState(false)
  const [modificarAbierto, setModificarAbierto] = useState(false)
  const [eliminando, setEliminando] = useState(false)
  const [aviso, setAviso] = useState<{ tipo: "ok" | "err"; texto: string } | null>(null)

  // Filtro por polígono: única fuente para todas las pestañas.
  const filtrado = useMemo(() => filterFeaturesByPolygon(dataset, poligono), [dataset, poligono])
  const resumen = useMemo(() => resumenDelFiltro(filtrado, poligono), [filtrado, poligono])
  const filas = useMemo(
    () => (tab === "general" ? [] : filtrado[tab] || []),
    [tab, filtrado]
  )
  const columnas = INFORM_COLUMNS[tab]
  const filasSeleccionadas = useMemo(
    () => filas.filter((f) => seleccion.has(claveDeFila(f))),
    [filas, seleccion]
  )

  const [prevPoligono, setPrevPoligono] = useState(poligono)
  if (prevPoligono !== poligono) {
    setPrevPoligono(poligono)
    setSeleccion(new Set())
  }

  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), 4500)
    return () => clearTimeout(t)
  }, [aviso])

  const tabs = useMemo(
    () =>
      INFORME_TABS.map((t) => ({
        id: t.id,
        label: t.label,
        count: t.id === "general" ? resumen.totalElementos : (filtrado[t.id] || []).length,
      })),
    [filtrado, resumen]
  )

  const notificar = useCallback((tipo: "ok" | "err", texto: string) => {
    setAviso({ tipo, texto })
  }, [])

  const abrirDetalle = useCallback((fila: InformeFeature) => {
    const props = fila.properties || {}
    const refId = props.__refId
    if (props.__origen === "cliente") {
      if (refId != null) {
        appEvents.emit("ftth:abrir-cliente", { id: Number(refId) })
      }
      return
    }
    const propsOriginales = props.__props
    if (propsOriginales) {
      appController.openElementProperties(propsOriginales, fila.geometry)
      return
    }
    if (refId != null) {
      void legacy.FTTHMapa?.showPropertiesModalById?.(refId)
    }
  }, [])

  const centrarEnMapa = useCallback((fila: InformeFeature) => {
    const props = fila.properties || {}
    if (
      props.__origen !== "cliente" &&
      props.__refId != null &&
      legacy.FTTHMapa &&
      typeof legacy.FTTHMapa.resaltarElemento === "function"
    ) {
      legacy.FTTHMapa.resaltarElemento(props.__refId)
      return
    }
    const centro = centroDeGeometria(fila.geometry)
    const map = getMap()
    if (centro && map && typeof map.easeTo === "function") {
      const zoom = Number(map.getZoom ? map.getZoom() : 17)
      map.easeTo({
        center: centro,
        zoom: Math.max(Number.isFinite(zoom) ? zoom : 17, 17),
        duration: 600,
        essential: true,
      })
    }
  }, [])

  const acciones: AccionesFila = useMemo(
    () => ({ onInfo: abrirDetalle, onCentrar: centrarEnMapa }),
    [abrirDetalle, centrarEnMapa]
  )

  const resaltarConjunto = useCallback(() => {
    const coords: LngLat[] = []
    for (const lista of Object.values(filtrado)) {
      for (const fila of lista) coords.push(...coordsDeFila(fila))
    }
    if (!coords.length) {
      notificar("err", "No hay elementos dentro del polígono para resaltar")
      return
    }
    onResaltarConjunto?.(coords)
    notificar("ok", `Resaltando ${resumen.totalElementos} elementos del área`)
  }, [filtrado, onResaltarConjunto, resumen.totalElementos, notificar])

  const exportarResumen = useCallback(() => {
    const lineas = [
      "Tipo de elemento;Cantidad;Detalle",
      ...resumen.porTipo.map((r) => [csvEscape(r.etiqueta), r.cantidad, csvEscape(r.detalle)].join(";")),
    ]
    descargarArchivo(
      nombreArchivoInforme("general", "csv"),
      lineas.join("\r\n"),
      "text/csv;charset=utf-8",
      true
    )
    notificar("ok", "Resumen general exportado")
  }, [resumen, notificar])

  const exportar = useCallback(
    (formato: "csv" | "csv-sel" | "geojson") => {
      if (tab === "general") {
        exportarResumen()
        return
      }
      const base =
        formato === "csv-sel" && filasSeleccionadas.length ? filasSeleccionadas : filas
      if (!base.length) {
        notificar("err", "No hay filas dentro del polígono para exportar")
        return
      }
      if (formato === "geojson") {
        const coleccion = {
          type: "FeatureCollection",
          features: base.map((f) => ({
            type: "Feature",
            geometry: f.geometry,
            properties: f.properties?.informe || {},
          })),
        }
        descargarArchivo(
          nombreArchivoInforme(tab, "geojson"),
          JSON.stringify(coleccion, null, 2),
          "application/geo+json",
          false
        )
      } else {
        const cols = columnas.filter((c) => c.id !== "acciones")
        const encabezado = cols.map((c) => csvEscape(c.label)).join(";")
        const lineas = base.map((f) => cols.map((c) => csvEscape(valorCsv(c.id, f))).join(";"))
        descargarArchivo(
          nombreArchivoInforme(tab, "csv"),
          [encabezado, ...lineas].join("\r\n"),
          "text/csv;charset=utf-8",
          true
        )
      }
      notificar("ok", `Exportadas ${base.length} filas de ${tab}`)
    },
    [tab, filas, filasSeleccionadas, columnas, exportarResumen, notificar]
  )

  const abrirModificar = useCallback(() => {
    if (filasSeleccionadas.length === 0) {
      notificar("err", "Selecciona al menos una fila para modificar")
      return
    }
    setModificarAbierto(true)
  }, [filasSeleccionadas, notificar])

  /** Tras aplicar cambios en la ventana "Modificar": refresca informe y mapa. */
  const alAplicarModificacion = useCallback(() => {
    if (legacy.FTTHMapa && typeof legacy.FTTHMapa.cargarTodosElementos === "function") {
      void legacy.FTTHMapa.cargarTodosElementos()
    }
    onRecargar()
  }, [onRecargar])

  const eliminarSeleccionados = useCallback(async () => {
    if (!puedeEscribir) {
      notificar("err", "Tu rol es de sólo lectura")
      setConfirmarEliminar(false)
      return
    }
    const idsElementos = new Set<number>()
    const idsClientes = new Set<number>()
    for (const fila of filasSeleccionadas) {
      const props = fila.properties || {}
      const refId = Number(props.__refId)
      if (!Number.isFinite(refId) || refId <= 0) continue
      if (props.__origen === "cliente") idsClientes.add(refId)
      else idsElementos.add(refId)
    }
    if (!idsElementos.size && !idsClientes.size) {
      setConfirmarEliminar(false)
      notificar("err", "Las filas seleccionadas no tienen un elemento asociado")
      return
    }
    setEliminando(true)
    let ok = 0
    let errores = 0
    for (const id of idsElementos) {
      try {
        const res = await fetch(`/api/elementos/${id}`, { method: "DELETE" })
        if (res.ok) ok += 1
        else errores += 1
      } catch {
        errores += 1
      }
    }
    for (const id of idsClientes) {
      try {
        const res = await fetch(`/api/clientes/${id}`, { method: "DELETE" })
        if (res.ok) ok += 1
        else errores += 1
      } catch {
        errores += 1
      }
    }
    setEliminando(false)
    setConfirmarEliminar(false)
    setSeleccion(new Set())
    notificar(errores ? "err" : "ok", `Eliminados ${ok}${errores ? ` · ${errores} con error` : ""}`)
    if (legacy.FTTHMapa && typeof legacy.FTTHMapa.cargarTodosElementos === "function") {
      void legacy.FTTHMapa.cargarTodosElementos()
    }
    onRecargar()
  }, [puedeEscribir, filasSeleccionadas, notificar, onRecargar])

  const cambiarProyecto = useCallback(() => {
    if (onCambiarProyecto) {
      onCambiarProyecto()
      return
    }
    appEvents.emit("project-selector:open")
  }, [onCambiarProyecto])

  const abrirSoporte = useCallback(() => {
    if (soporteHref) {
      window.open(soporteHref, "_blank", "noopener,noreferrer")
      return
    }
    showToast("Soporte: canal no configurado (supportHref)", "info")
  }, [soporteHref])

  const resaltarSeleccion = useCallback(() => {
    if (filasSeleccionadas.length !== 1) {
      notificar("err", "Selecciona exactamente una fila para resaltar")
      return
    }
    centrarEnMapa(filasSeleccionadas[0])
  }, [filasSeleccionadas, centrarEnMapa, notificar])

  if (!open) return null

  const areaTexto = formatearArea(resumen.area.m2)

  const footer = (
    <>
      <div className="flex-1 min-w-0 text-[10.5px] text-[#64748b] truncate pr-2">
        {aviso ? (
          <span className={aviso.tipo === "ok" ? "text-emerald-700 font-semibold" : "text-red-600 font-semibold"}>
            {aviso.texto}
          </span>
        ) : poligono ? (
          `Polígono activo · ${resumen.totalElementos} elementos en el área · ${areaTexto} · perímetro ${resumen.area.textoPerimetro}`
        ) : (
          "Sin polígono activo"
        )}
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" size="sm" className="h-7 px-2.5 text-[11px] gap-1">
            <Download className="size-3" /> Exportar <ChevronDown className="size-3" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>
            {tab === "general" ? "Exportar resumen" : `Exportar ${filas.length} filas filtradas`}
          </DropdownMenuLabel>
          <DropdownMenuItem onClick={() => exportar("csv")}>CSV (filtradas)</DropdownMenuItem>
          <DropdownMenuItem onClick={() => exportar("csv-sel")} disabled={!filasSeleccionadas.length}>
            CSV (seleccionadas)
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => exportar("geojson")}>GeoJSON (filtradas)</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Button
        type="button"
        size="sm"
        data-action="abrir-cotizacion"
        className="h-7 px-2.5 text-[11px] gap-1"
        onClick={() =>
          appController.openCotizacion({
            proyectoId,
            proyectoNombre,
            poligono,
            areaM2: resumen.area.m2,
            perimetroM: resumen.area.perimetroM,
            totalElementos: resumen.totalElementos,
          })
        }
        disabled={!proyectoId || !poligono}
        title="Calcular presupuesto BOM recortado al polígono"
      >
        <Calculator className="size-3" /> Cotizar / Presupuesto
      </Button>

      <Button
        type="button"
        size="sm"
        className="h-7 px-2.5 text-[11px] gap-1"
        onClick={cambiarProyecto}
        title="Cambiar el proyecto activo"
      >
        <FolderGit2 className="size-3" /> Cambiar proyecto
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" size="sm" className="h-7 px-2.5 text-[11px] gap-1">
            <Wrench className="size-3" /> Herramientas <ChevronDown className="size-3" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>Herramientas de red</DropdownMenuLabel>
          <DropdownMenuItem onClick={onMedirDistancia}>
            <Ruler className="size-3" /> Medir distancia
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onDibujarArea}>
            <Shapes className="size-3" /> Dibujar nueva área
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={resaltarConjunto}>
            <Crosshair className="size-3" /> Resaltar conjunto filtrado
          </DropdownMenuItem>
          <DropdownMenuItem onClick={resaltarSeleccion} disabled={filasSeleccionadas.length !== 1}>
            <Info className="size-3" /> Resaltar fila seleccionada
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={onLimpiarPoligono}>
            <Trash2 className="size-3" /> Limpiar polígono
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Button
        type="button"
        size="sm"
        className="h-7 px-2.5 text-[11px] gap-1"
        onClick={abrirModificar}
        disabled={!puedeEscribir || filasSeleccionadas.length === 0}
        title={
          puedeEscribir
            ? "Abrir la ventana Modificar (Tipo, Color, Adicionar/Eliminar etiquetas)"
            : "Tu rol es de sólo lectura"
        }
      >
        <Pencil className="size-3" /> Modificar
      </Button>

      <Button
        type="button"
        size="sm"
        variant="destructive"
        className="h-7 px-2.5 text-[11px] gap-1"
        onClick={() => setConfirmarEliminar(true)}
        disabled={!puedeEscribir || filasSeleccionadas.length === 0}
        title={puedeEscribir ? "Eliminar los elementos seleccionados" : "Tu rol es de sólo lectura"}
      >
        <Trash2 className="size-3" /> Eliminar
      </Button>

      <Button
        type="button"
        size="sm"
        className="h-7 px-2.5 text-[11px] gap-1"
        onClick={onRecargar}
        disabled={cargando}
        title="Re-ejecutar la consulta espacial contra el polígono activo"
      >
        <RefreshCw className={cn("size-3", cargando && "animate-spin")} /> Recarga
      </Button>
    </>
  )

  return (
    <>
      <InformeWindow
        open={open}
        onClose={onClose}
        tabs={tabs}
        activeTab={tab}
        onTabChange={setTab}
        subtitle={
          <>
            {esDemo ? "DEMO · " : ""}
            {proyectoNombre || (proyectoId ? `Proyecto #${proyectoId}` : "Proyecto")}
            {poligono ? ` · ${areaTexto}` : ""}
          </>
        }
        cargando={cargando}
        headerActions={
          tab !== "general" && filas.length > 0 ? (
            <button
              type="button"
              onClick={resaltarConjunto}
              title="Resaltar en el mapa todo el conjunto filtrado"
              className="flex items-center gap-1 h-7 px-2 text-[10px] font-semibold bg-white/15 text-white hover:bg-white/30 cursor-pointer"
            >
              <Crosshair className="size-3" /> Resaltar
            </button>
          ) : null
        }
        footer={footer}
      >
        {tab === "general" ? (
          <ResumenGeneral resumen={resumen} />
        ) : (
          <InformeGrid
            columnas={columnas}
            filas={filas}
            seleccion={seleccion}
            onSeleccion={setSeleccion}
            acciones={acciones}
            claveFila={claveDeFila}
            mensajeVacio={
              cargando
                ? "Consultando elementos dentro del polígono…"
                : `Sin elementos de tipo "${
                    tabs.find((t) => t.id === tab)?.label || tab
                  }" dentro del polígono`
            }
          />
        )}

        {mostrarSoporte && (
          <button
            type="button"
            onClick={abrirSoporte}
            title="Soporte"
            aria-label="Soporte"
            className="absolute bottom-3 right-3 z-20 size-9 flex items-center justify-center bg-emerald-500 text-white border border-emerald-700 shadow-lg hover:bg-emerald-600 cursor-pointer"
          >
            <MessageCircle className="size-4" />
          </button>
        )}
      </InformeWindow>

      <ModalShell
        open={confirmarEliminar}
        onClose={() => !eliminando && setConfirmarEliminar(false)}
        eyebrow="Confirmar eliminación"
        title={`Eliminar ${filasSeleccionadas.length} fila(s)`}
        icon={<Trash2 className="w-3.5 h-3.5" />}
        widthClassName="w-[440px] max-w-[95vw]"
        closeTitle="Cancelar"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmarEliminar(false)}
              disabled={eliminando}
              className="h-8 px-3 text-xs"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={eliminarSeleccionados}
              disabled={eliminando}
              className="h-8 px-3.5 text-xs"
            >
              {eliminando ? "Eliminando..." : "Eliminar definitivamente"}
            </Button>
          </>
        }
      >
        <div className="p-4 text-xs text-[#334155] flex flex-col gap-2">
          <p>Se eliminarán de la base de datos los elementos seleccionados (no se puede deshacer).</p>
          <p className="text-[11px] text-[#64748b]">
            El informe se recargará automáticamente con el polígono activo al terminar.
          </p>
        </div>
      </ModalShell>

      <ModificarAtributoModal
        open={modificarAbierto}
        onClose={() => setModificarAbierto(false)}
        filas={filasSeleccionadas}
        proyectoId={proyectoId}
        puedeEscribir={puedeEscribir}
        onAplicado={alAplicarModificacion}
      />
    </>
  )
}


// ── Pestaña "General": resumen consolidado SOLO del subconjunto filtrado ──────

const TarjetaResumen: React.FC<{ titulo: string; valor: string; detalle: string }> = ({
  titulo,
  valor,
  detalle,
}) => (
  <div className="border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 flex flex-col gap-0.5 min-w-0">
    <span className="text-[9.5px] font-bold uppercase tracking-wide text-[#64748b] truncate">
      {titulo}
    </span>
    <span className="text-base font-bold text-[#09192d] font-mono leading-tight truncate">{valor}</span>
    <span className="text-[10px] text-[#64748b] truncate" title={detalle}>
      {detalle}
    </span>
  </div>
)

const ResumenGeneral: React.FC<{ resumen: ReturnType<typeof resumenDelFiltro> }> = ({ resumen }) => (
  <div className="flex-1 min-h-0 overflow-auto p-3 flex flex-col gap-3 bg-white">
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
      <TarjetaResumen
        titulo="Elementos en el área"
        valor={String(resumen.totalElementos)}
        detalle={`${resumen.estados.implementado} implementados · ${resumen.estados.certificado} certificados`}
      />
      <TarjetaResumen
        titulo="Cables"
        valor={String(resumen.cables.cantidad)}
        detalle={`Longitud ${resumen.cables.texto}`}
      />
      <TarjetaResumen
        titulo="Ductos"
        valor={String(resumen.ductos.cantidad)}
        detalle={`Longitud ${resumen.ductos.texto}`}
      />
      <TarjetaResumen
        titulo="Puertos"
        valor={`${resumen.puertos.libres} / ${resumen.puertos.total}`}
        detalle={`${resumen.puertos.clientes} clientes · ${resumen.puertos.reservados} reservados`}
      />
      <TarjetaResumen
        titulo="Pendientes"
        valor={String(resumen.pendientes)}
        detalle="tareas registradas en el área"
      />
      <TarjetaResumen
        titulo="En proyecto"
        valor={String(resumen.estados.enProyecto)}
        detalle="pendientes de implementar"
      />
      <TarjetaResumen
        titulo="Iluminados"
        valor={String(resumen.estados.iluminado)}
        detalle="con luz activa en el área"
      />
      <TarjetaResumen
        titulo="Área del polígono"
        valor={resumen.area.texto}
        detalle={`Perímetro ${resumen.area.textoPerimetro}`}
      />
    </div>

    <div className="border border-[#e2e8f0]">
      <div className="px-2.5 py-1.5 bg-[#eef2f7] text-[10px] font-bold uppercase tracking-wide text-[#334155]">
        Conteo por tipo · sólo lo contenido o interceptado por el polígono
      </div>
      <table className="w-full text-[11px] border-collapse">
        <thead>
          <tr className="text-[10px] uppercase tracking-wide text-[#475569]">
            <th className="w-9 px-2 py-1 text-right border-b border-r border-[#dbe3ec] bg-[#f8fafc]">#</th>
            <th className="px-2 py-1 text-left border-b border-r border-[#dbe3ec] bg-[#f8fafc]">
              Tipo de elemento
            </th>
            <th className="w-28 px-2 py-1 text-right border-b border-r border-[#dbe3ec] bg-[#f8fafc]">
              Cantidad
            </th>
            <th className="px-2 py-1 text-left border-b border-[#dbe3ec] bg-[#f8fafc]">Detalle</th>
          </tr>
        </thead>
        <tbody>
          {resumen.porTipo.map((fila, indice) => (
            <tr key={fila.id} className="hover:bg-[#f8fafc]">
              <td className="px-2 py-1 text-right font-mono text-[10px] text-[#64748b] border-b border-r border-[#eef2f7]">
                {indice + 1}
              </td>
              <td className="px-2 py-1 border-b border-r border-[#eef2f7]">{fila.etiqueta}</td>
              <td
                className={cn(
                  "px-2 py-1 text-right font-mono border-b border-r border-[#eef2f7]",
                  fila.cantidad === 0 ? "text-[#94a3b8]" : "text-[#09192d] font-semibold"
                )}
              >
                {fila.cantidad}
              </td>
              <td className="px-2 py-1 text-[#475569] border-b border-[#eef2f7]">
                {fila.detalle || <span className="text-[#cbd5e1]">—</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
)

