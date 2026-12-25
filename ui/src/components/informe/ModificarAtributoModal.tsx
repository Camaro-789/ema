/**
 * ModificarAtributoModal.tsx — Ventana "Modificar" del Informe.
 *
 * Se abre desde el botón **Modificar** de la barra inferior del Informe, con la
 * misma estética de ventana azul (título "Modificar", maximizar y cerrar) y un
 * selector con los atributos editables de los elementos seleccionados:
 *
 *   Tipo               → cambia la plantilla (PUT /api/elementos/{id} tipo_id)
 *   Color              → color del elemento en el mapa (propiedades_instancia.color)
 *   Adicionar etiquetas → suma etiquetas del catálogo del proyecto
 *   Eliminar etiquetas  → quita etiquetas presentes en los elementos
 *
 * Los cambios se aplican a TODAS las filas seleccionadas (sólo elementos del
 * mapa; las filas de clientes CRM se omiten porque se editan en su ficha).
 */
import React, { useCallback, useEffect, useMemo, useState } from "react"
import { Check, Loader2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { api, type FtthColorItem, type FtthEtiquetaItem, type FtthTipoItem } from "@/lib/api"
import type { InformeFeature } from "@/lib/informe/geo"
import { cn } from "@/lib/utils"
import { InformeWindow } from "./InformeWindow"
import { showToast } from "@/lib/ui/toast"

type Atributo = "tipo" | "color" | "etiquetas-add" | "etiquetas-del"

const OPCIONES: Array<{ valor: Atributo; etiqueta: string }> = [
  { valor: "tipo", etiqueta: "Tipo" },
  { valor: "color", etiqueta: "Color" },
  { valor: "etiquetas-add", etiqueta: "Adicionar etiquetas" },
  { valor: "etiquetas-del", etiqueta: "Eliminar etiquetas" },
]

export interface ModificarAtributoModalProps {
  open: boolean
  onClose: () => void
  /** Filas seleccionadas en la grilla del Informe. */
  filas: InformeFeature[]
  proyectoId: number | null
  puedeEscribir: boolean
  /** Se llama tras aplicar cambios (recarga el informe y el mapa). */
  onAplicado: () => void
}

function instanciaDe(fila: InformeFeature): Record<string, any> {
  const inst = fila?.properties?.__props?.propiedades_instancia
  return inst && typeof inst === "object" && !Array.isArray(inst) ? { ...inst } : {}
}

function etiquetasDe(fila: InformeFeature): string[] {
  const inst = instanciaDe(fila)
  if (Array.isArray(inst.etiquetas)) return inst.etiquetas.filter(Boolean).map(String)
  if (inst.etiqueta) return [String(inst.etiqueta)]
  // Respaldo para filas sin `__props` (dataset de ejemplo / DTO reducido).
  const rotulo = fila?.properties?.informe?.etiqueta
  if (typeof rotulo === "string" && rotulo.trim()) {
    return rotulo
      .split(",")
      .map((parte) => parte.trim())
      .filter(Boolean)
  }
  return []
}

function categoriaDe(fila: InformeFeature): string {
  const props = fila?.properties?.__props || {}
  const informe = fila?.properties?.informe || {}
  return String(props.categoria || informe.categoria || "").trim().toLowerCase()
}

export const ModificarAtributoModal: React.FC<ModificarAtributoModalProps> = ({
  open,
  onClose,
  filas,
  proyectoId,
  puedeEscribir,
  onAplicado,
}) => {
  const [atributo, setAtributo] = useState<Atributo | "">("")
  const [tipos, setTipos] = useState<FtthTipoItem[]>([])
  const [colores, setColores] = useState<FtthColorItem[]>([])
  const [etiquetasCatalogo, setEtiquetasCatalogo] = useState<FtthEtiquetaItem[]>([])
  const [cargandoCatalogo, setCargandoCatalogo] = useState(false)
  const [tipoElegido, setTipoElegido] = useState("")
  const [colorElegido, setColorElegido] = useState("")
  const [etiquetasNuevas, setEtiquetasNuevas] = useState<Set<string>>(new Set())
  const [etiquetasQuitar, setEtiquetasQuitar] = useState<Set<string>>(new Set())
  const [aplicando, setAplicando] = useState(false)
  const [resultado, setResultado] = useState<{ tipo: "ok" | "err"; texto: string } | null>(null)

  /** Filas que representan un elemento del mapa (se excluyen clientes CRM). */
  const elementos = useMemo(
    () =>
      (filas || []).filter(
        (f) => (f.properties?.__origen ?? "elemento") !== "cliente" && Number(f.properties?.__refId) > 0
      ),
    [filas]
  )
  const clientesOmitidos = Math.max(0, (filas || []).length - elementos.length)

  const etiquetasExistentes = useMemo(() => {
    const set = new Set<string>()
    for (const fila of elementos) for (const tag of etiquetasDe(fila)) set.add(tag)
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [elementos])

  const [prevOpen, setPrevOpen] = useState(open)
  const [prevFilas, setPrevFilas] = useState(filas)
  if (prevOpen !== open || prevFilas !== filas) {
    setPrevOpen(open)
    setPrevFilas(filas)
    if (open) {
      setAtributo("")
      setTipoElegido("")
      setColorElegido("")
      setEtiquetasNuevas(new Set())
      setEtiquetasQuitar(new Set())
      setResultado(null)
    }
  }

  // Catálogos del proyecto (se piden sólo cuando hacen falta).
  useEffect(() => {
    if (!open || !atributo || !proyectoId) return
    let cancelado = false
    const cargar = async () => {
      await Promise.resolve()
      if (cancelado) return
      setCargandoCatalogo(true)
      try {
        if (atributo === "tipo") {
          const categorias = Array.from(new Set(elementos.map(categoriaDe).filter(Boolean)))
          const respuestas = await Promise.all(
            categorias.map((cat) => api.getTipos(cat, proyectoId).catch(() => [] as FtthTipoItem[]))
          )
          const vistos = new Set<number>()
          const lista: FtthTipoItem[] = []
          for (const grupo of respuestas) {
            for (const t of grupo) {
              if (!vistos.has(Number(t.id))) {
                vistos.add(Number(t.id))
                lista.push(t)
              }
            }
          }
          if (!cancelado) setTipos(lista)
        } else if (atributo === "color") {
          const lista = await api.getColores(proyectoId).catch(() => [] as FtthColorItem[])
          if (!cancelado) setColores(lista)
        } else if (atributo === "etiquetas-add") {
          const lista = await api.getEtiquetas(proyectoId).catch(() => [] as FtthEtiquetaItem[])
          if (!cancelado) setEtiquetasCatalogo(lista)
        }
      } finally {
        if (!cancelado) setCargandoCatalogo(false)
      }
    }
    void cargar()
    return () => {
      cancelado = true
    }
  }, [open, atributo, proyectoId, elementos])

  const alternar = useCallback(
    (setter: React.Dispatch<React.SetStateAction<Set<string>>>, valor: string) => {
      setter((prev) => {
        const siguiente = new Set(prev)
        if (siguiente.has(valor)) siguiente.delete(valor)
        else siguiente.add(valor)
        return siguiente
      })
    },
    []
  )

  const aplicar = useCallback(async () => {
    if (!atributo) {
      setResultado({ tipo: "err", texto: "Seleccione el atributo a modificar" })
      return
    }
    if (!puedeEscribir) {
      setResultado({ tipo: "err", texto: "Tu rol es de sólo lectura" })
      return
    }
    if (!elementos.length) {
      setResultado({
        tipo: "err",
        texto: "Las filas seleccionadas no son elementos editables (los clientes se modifican en su ficha)",
      })
      return
    }
    if (atributo === "tipo" && !tipoElegido) {
      setResultado({ tipo: "err", texto: "Seleccione el nuevo tipo" })
      return
    }
    if (atributo === "color" && !colorElegido) {
      setResultado({ tipo: "err", texto: "Seleccione un color" })
      return
    }
    if (atributo === "etiquetas-add" && etiquetasNuevas.size === 0) {
      setResultado({ tipo: "err", texto: "Marque al menos una etiqueta para adicionar" })
      return
    }
    if (atributo === "etiquetas-del" && etiquetasQuitar.size === 0) {
      setResultado({ tipo: "err", texto: "Marque al menos una etiqueta para eliminar" })
      return
    }

    setAplicando(true)
    setResultado(null)
    let ok = 0
    let errores = 0
    let primerError = ""

    for (const fila of elementos) {
      const id = Number(fila.properties?.__refId)
      const inst = instanciaDe(fila)
      try {
        if (atributo === "tipo") {
          await api.updateElemento(id, { tipo_id: Number(tipoElegido) })
        } else if (atributo === "color") {
          await api.updateElemento(id, { propiedades_instancia: { color: colorElegido } })
        } else if (atributo === "etiquetas-add") {
          const actuales = etiquetasDe(fila)
          const combinadas = Array.from(new Set([...actuales, ...Array.from(etiquetasNuevas)]))
          const coloresMap: Record<string, string> = { ...(inst.etiquetas_colores || {}) }
          for (const et of etiquetasCatalogo) {
            if (etiquetasNuevas.has(et.nombre)) coloresMap[et.nombre] = et.color || "#0284c7"
          }
          await api.updateElemento(id, {
            propiedades_instancia: {
              etiquetas: combinadas,
              etiquetas_colores: coloresMap,
              etiqueta: combinadas[0] || "",
            },
          })
        } else {
          const actuales = etiquetasDe(fila)
          const restantes = actuales.filter((tag) => !etiquetasQuitar.has(tag))
          const coloresMap: Record<string, string> = { ...(inst.etiquetas_colores || {}) }
          for (const tag of Array.from(etiquetasQuitar)) delete coloresMap[tag]
          await api.updateElemento(id, {
            propiedades_instancia: {
              etiquetas: restantes,
              etiquetas_colores: coloresMap,
              etiqueta: restantes[0] || "",
            },
          })
        }
        ok += 1
      } catch (err) {
        errores += 1
        if (!primerError) primerError = (err as Error).message
      }
    }

    setAplicando(false)
    const nombreAtributo = OPCIONES.find((o) => o.valor === atributo)?.etiqueta || atributo

    if (ok > 0) {
      const texto = `${nombreAtributo}: ${ok} elemento(s) actualizado(s)${
        errores ? ` · ${errores} con error (${primerError})` : ""
      }`
      showToast(texto, errores ? "info" : "success")
      onAplicado()
      onClose()
      return
    }
    setResultado({
      tipo: "err",
      texto: `No se pudo actualizar: ${primerError || "sin respuesta del servidor"}`,
    })
  }, [
    atributo,
    puedeEscribir,
    elementos,
    tipoElegido,
    colorElegido,
    etiquetasNuevas,
    etiquetasQuitar,
    etiquetasCatalogo,
    onAplicado,
    onClose,
  ])


  if (!open) return null

  return (
    <InformeWindow
      open={open}
      onClose={onClose}
      title="Modificar"
      icon={null}
      compactControls
      width={360}
      height="auto"
    >
      <div className="p-3 flex flex-col gap-2.5 bg-white">
        <Select
          value={atributo || undefined}
          onValueChange={(valor) => {
            setAtributo(valor as Atributo)
            setResultado(null)
          }}
        >
          <SelectTrigger className="h-9 w-full border-[#5B9BD5] text-[12.5px] font-medium text-[#1F4E79]">
            <SelectValue placeholder="Seleccione el atributo a modificar" />
          </SelectTrigger>
          <SelectContent>
            {OPCIONES.map((op) => (
              <SelectItem key={op.valor} value={op.valor} className="text-[12.5px] py-2">
                {op.etiqueta}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {atributo === "tipo" && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wide text-[#64748b]">
              Nuevo tipo
            </span>
            {cargandoCatalogo ? (
              <span className="text-[11px] text-[#64748b]">Cargando plantillas…</span>
            ) : tipos.length === 0 ? (
              <span className="text-[11px] text-[#b45309]">
                No hay plantillas para la categoría de los elementos seleccionados.
              </span>
            ) : (
              <Select value={tipoElegido || undefined} onValueChange={setTipoElegido}>
                <SelectTrigger className="h-8 w-full text-[11.5px]">
                  <SelectValue placeholder="Seleccione el nuevo tipo" />
                </SelectTrigger>
                <SelectContent>
                  {tipos.map((tipo) => (
                    <SelectItem key={tipo.id} value={String(tipo.id)} className="text-[11.5px]">
                      {tipo.nombre_id}
                      <span className="text-[#94a3b8]"> · {tipo.categoria}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        )}

        {atributo === "color" && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wide text-[#64748b]">
              Color del elemento
            </span>
            {cargandoCatalogo ? (
              <span className="text-[11px] text-[#64748b]">Cargando colores…</span>
            ) : (
              <div className="grid grid-cols-2 gap-1.5 max-h-40 overflow-auto">
                {colores.map((color) => {
                  const activo = colorElegido.toLowerCase() === color.hex.toLowerCase()
                  return (
                    <button
                      key={color.id}
                      type="button"
                      onClick={() => setColorElegido(color.hex)}
                      className={cn(
                        "flex items-center gap-2 px-2 py-1.5 border text-[11px] text-left cursor-pointer",
                        activo
                          ? "border-[#0085c8] bg-[#e6f3fb] text-[#1F4E79] font-semibold"
                          : "border-[#e2e8f0] hover:bg-[#f8fafc]"
                      )}
                    >
                      <span
                        className="inline-block size-3.5 shrink-0 border border-black/20"
                        style={{ backgroundColor: color.hex }}
                      />
                      <span className="truncate">{color.nombre}</span>
                    </button>
                  )
                })}
              </div>
            )}
            <div className="flex items-center gap-2 pt-0.5">
              <label className="text-[11px] text-[#475569]">Personalizado</label>
              <input
                type="color"
                value={colorElegido || "#3B82F6"}
                onChange={(e) => setColorElegido(e.target.value)}
                className="h-7 w-9 border border-[#cbd5e1] bg-white cursor-pointer"
              />
              <span className="font-mono text-[10.5px] text-[#64748b]">{colorElegido || "—"}</span>
            </div>
          </div>
        )}


        {atributo === "etiquetas-add" && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wide text-[#64748b]">
              Etiquetas disponibles
            </span>
            {cargandoCatalogo ? (
              <span className="text-[11px] text-[#64748b]">Cargando etiquetas…</span>
            ) : etiquetasCatalogo.length === 0 ? (
              <span className="text-[11px] text-[#b45309]">
                El proyecto no tiene etiquetas en el catálogo.
              </span>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-auto">
                {etiquetasCatalogo.map((etiqueta) => {
                  const activa = etiquetasNuevas.has(etiqueta.nombre)
                  return (
                    <button
                      key={etiqueta.id}
                      type="button"
                      onClick={() => alternar(setEtiquetasNuevas, etiqueta.nombre)}
                      className={cn(
                        "inline-flex items-center gap-1.5 px-2 py-1 border text-[11px] cursor-pointer",
                        activa
                          ? "border-[#0085c8] bg-[#e6f3fb] text-[#1F4E79] font-semibold"
                          : "border-[#e2e8f0] hover:bg-[#f8fafc]"
                      )}
                    >
                      <span
                        className="inline-block size-2.5 shrink-0 border border-black/20"
                        style={{ backgroundColor: etiqueta.color || "#0284c7" }}
                      />
                      {etiqueta.nombre}
                      {activa && <Check className="size-3 shrink-0" />}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {atributo === "etiquetas-del" && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wide text-[#64748b]">
              Etiquetas de los elementos seleccionados
            </span>
            {etiquetasExistentes.length === 0 ? (
              <span className="text-[11px] text-[#b45309]">
                Los elementos seleccionados no tienen etiquetas.
              </span>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-auto">
                {etiquetasExistentes.map((nombre) => {
                  const marcada = etiquetasQuitar.has(nombre)
                  return (
                    <button
                      key={nombre}
                      type="button"
                      onClick={() => alternar(setEtiquetasQuitar, nombre)}
                      className={cn(
                        "inline-flex items-center gap-1.5 px-2 py-1 border text-[11px] cursor-pointer",
                        marcada
                          ? "border-red-500 bg-red-50 text-red-700 font-semibold line-through"
                          : "border-[#e2e8f0] hover:bg-[#f8fafc]"
                      )}
                    >
                      {nombre}
                      {marcada && <X className="size-3 shrink-0" />}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {resultado && (
          <div
            className={cn(
              "px-2 py-1.5 text-[11px] border",
              resultado.tipo === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-red-50 border-red-200 text-red-700"
            )}
          >
            {resultado.texto}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[10px] text-[#64748b] leading-tight">
            {elementos.length} elemento(s)
            {clientesOmitidos ? ` · ${clientesOmitidos} cliente(s) omitido(s)` : ""}
          </span>
          <div className="flex gap-1.5 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={aplicando}
              className="h-7 px-2.5 text-[11px]"
            >
              Cerrar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={aplicar}
              disabled={aplicando || !atributo || !puedeEscribir}
              className="h-7 px-2.5 text-[11px] gap-1"
              title={puedeEscribir ? "Aplicar a los elementos seleccionados" : "Tu rol es de sólo lectura"}
            >
              {aplicando ? <Loader2 className="size-3 animate-spin" /> : <Check className="size-3" />}
              Aplicar
            </Button>
          </div>
        </div>
      </div>
    </InformeWindow>
  )
}

