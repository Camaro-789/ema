import React, { useEffect, useRef } from "react"
import { generarMatrizQrDeterminista, normalizarPlantillaConfig } from "@/lib/costos/plantillas"
import type {
  CotizacionLineaDto,
  EmpresaPerfilDto,
  FichaElementoDto,
  PlantillaConfigJson,
  TipoDocumentoPlantilla,
} from "@/lib/costos/types"
import { formatearArea, formatearDistancia } from "@/lib/informe/geo"

export interface DocumentoImprimibleProps {
  tipoDocumento: TipoDocumentoPlantilla
  config: PlantillaConfigJson
  empresa: EmpresaPerfilDto | null
  folio?: string
  fecha?: string
  proyectoNombre?: string
  clienteNombre?: string
  areaM2?: number
  perimetroM?: number
  moneda?: string
  lineas?: CotizacionLineaDto[]
  resumenConteos?: Record<string, number>
  subtotal?: number
  impuestoPct?: number
  total?: number
  ficha?: FichaElementoDto | null
  checklistEstado?: boolean[]
  notasExtra?: string
}

const QrCanvas: React.FC<{ payload: string; label: string }> = ({ payload, label }) => {
  const ref = useRef<HTMLCanvasElement | null>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    const matrix = generarMatrizQrDeterminista(payload, 21)
    const scale = 3
    canvas.width = matrix.length * scale
    canvas.height = matrix.length * scale
    ctx.fillStyle = "#ffffff"
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = "#0f172a"
    for (let r = 0; r < matrix.length; r += 1) {
      for (let c = 0; c < matrix[r].length; c += 1) {
        if (matrix[r][c]) ctx.fillRect(c * scale, r * scale, scale, scale)
      }
    }
  }, [payload])

  return (
    <div className="flex flex-col items-center gap-1 border border-slate-200 p-1.5 bg-white">
      <canvas ref={ref} width={63} height={63} className="block" />
      <span className="text-[8.5px] text-slate-500 text-center max-w-[90px] leading-tight">{label}</span>
    </div>
  )
}

const CroquisCanvas: React.FC<{
  titulo: string
  ficha?: FichaElementoDto | null
  resumenConteos?: Record<string, number>
}> = ({ titulo, ficha, resumenConteos }) => {
  const ref = useRef<HTMLCanvasElement | null>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    const w = 520
    const h = 116
    canvas.width = w
    canvas.height = h
    ctx.fillStyle = "#f8fafc"
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = "#cbd5e1"
    ctx.strokeRect(0.5, 0.5, w - 1, h - 1)

    // Rejilla suave técnica
    ctx.strokeStyle = "#e2e8f0"
    ctx.lineWidth = 1
    for (let x = 26; x < w; x += 26) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
      ctx.stroke()
    }

    if (ficha) {
      const cx = w / 2
      const cy = h / 2
      // Cables de entrada/salida
      const izq = ficha.cables.filter((c) => c.lado === "A")
      const der = ficha.cables.filter((c) => c.lado !== "A")
      ctx.strokeStyle = "#0085c8"
      ctx.lineWidth = 2.5
      izq.slice(0, 3).forEach((c, i) => {
        const y = 30 + i * 26
        ctx.beginPath()
        ctx.moveTo(30, y)
        ctx.lineTo(cx - 56, cy)
        ctx.stroke()
        ctx.fillStyle = "#0f172a"
        ctx.font = "10px Inter, sans-serif"
        ctx.fillText(c.nombre.slice(0, 18), 32, y - 5)
      })
      der.slice(0, 3).forEach((c, i) => {
        const y = 30 + i * 26
        ctx.beginPath()
        ctx.moveTo(cx + 56, cy)
        ctx.lineTo(w - 30, y)
        ctx.stroke()
        ctx.fillStyle = "#0f172a"
        ctx.font = "10px Inter, sans-serif"
        ctx.fillText(c.nombre.slice(0, 18), w - 150, y - 5)
      })
      // Nodo central
      ctx.fillStyle = "#09192d"
      ctx.fillRect(cx - 56, cy - 26, 112, 52)
      ctx.fillStyle = "#38bdf8"
      ctx.font = "bold 10px Inter, sans-serif"
      ctx.textAlign = "center"
      ctx.fillText(ficha.categoria.toUpperCase(), cx, cy - 6)
      ctx.fillStyle = "#ffffff"
      ctx.font = "10px Inter, sans-serif"
      ctx.fillText(ficha.nombre.slice(0, 16), cx, cy + 10)
      ctx.textAlign = "left"
    } else {
      const entries = Object.entries(resumenConteos ?? {}).slice(0, 6)
      ctx.fillStyle = "#09192d"
      ctx.font = "bold 11px Inter, sans-serif"
      ctx.fillText(titulo || "Esquema de zona", 14, 22)
      entries.forEach(([k, v], i) => {
        const x = 14 + (i % 3) * 165
        const y = 48 + Math.floor(i / 3) * 32
        ctx.fillStyle = "#ffffff"
        ctx.fillRect(x, y - 14, 150, 24)
        ctx.strokeStyle = "#0085c8"
        ctx.strokeRect(x, y - 14, 150, 24)
        ctx.fillStyle = "#0f172a"
        ctx.font = "10px Inter, sans-serif"
        ctx.fillText(`${k}: ${v}`, x + 8, y + 2)
      })
    }
  }, [titulo, ficha, resumenConteos])

  return <canvas ref={ref} className="w-full h-auto border border-slate-200 block" />
}

/**
 * Renderizador reutilizable de hoja blanca A4 (Cotización, Lista de materiales,
 * Informe de zona y Fichas de campo Caja/Manga/Armario).
 */
export const DocumentoImprimible: React.FC<DocumentoImprimibleProps> = ({
  tipoDocumento,
  config: rawConfig,
  empresa,
  folio = "DOC-001",
  fecha,
  proyectoNombre = "",
  clienteNombre = "",
  areaM2 = 0,
  perimetroM = 0,
  moneda = "USD",
  lineas = [],
  resumenConteos = {},
  subtotal = 0,
  impuestoPct = 0,
  total = 0,
  ficha = null,
  checklistEstado,
  notasExtra,
}) => {
  const cfg = normalizarPlantillaConfig(rawConfig, tipoDocumento)
  const color = empresa?.color_corporativo || "#09192d"
  const [defaultFecha] = React.useState(() => new Date().toISOString().slice(0, 10))
  const fechaTexto = fecha || defaultFecha
  const checklistItems =
    cfg.checklist.length > 0 ? cfg.checklist : ficha?.checklist_defecto ?? []

  return (
    <article
      className="ftth-print-sheet bg-white text-slate-900 border border-slate-300 shadow-sm p-6 text-[11px] leading-snug"
      style={{ fontFamily: "Inter, system-ui, sans-serif" }}
    >
      {/* Encabezado corporativo */}
      <header
        className="flex items-start justify-between gap-4 border-b-2 pb-3 mb-3"
        style={{ borderColor: color }}
      >
        <div className="flex items-start gap-3">
          {cfg.encabezado.mostrarLogo && empresa?.logo_url && (
            <img src={empresa.logo_url} alt="Logo" className="max-h-12 max-w-[120px] object-contain" />
          )}
          <div>
            <div className="text-sm font-bold" style={{ color }}>
              {empresa?.razon_social || "Empresa FTTH"}
            </div>
            {cfg.encabezado.mostrarDatosFiscales && (
              <div className="text-[9.5px] text-slate-600 space-y-0.5">
                {empresa?.documento_fiscal && <div className="font-mono">{empresa.documento_fiscal}</div>}
                {empresa?.direccion && <div>{empresa.direccion}</div>}
                <div>
                  {[empresa?.telefono, empresa?.correo, empresa?.web].filter(Boolean).join(" · ")}
                </div>
              </div>
            )}
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="text-xs font-extrabold uppercase tracking-wide" style={{ color }}>
            {cfg.encabezado.tituloDocumento}
          </div>
          {cfg.encabezado.mostrarFolio && (
            <div className="font-mono text-[10px] font-semibold text-slate-700">{folio}</div>
          )}
          {cfg.encabezado.mostrarFecha && (
            <div className="text-[9.5px] text-slate-500">Fecha: {fechaTexto}</div>
          )}
        </div>
      </header>

      {/* Metadatos */}
      <section className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-3 border border-slate-200 bg-slate-50 p-2 text-[10px]">
        {cfg.metadatos.proyecto && proyectoNombre && (
          <div><span className="font-semibold text-slate-500">Proyecto:</span> {proyectoNombre}</div>
        )}
        {cfg.metadatos.cliente && (
          <div><span className="font-semibold text-slate-500">Cliente:</span> {clienteNombre || "—"}</div>
        )}
        {cfg.metadatos.areaPerimetro && (areaM2 > 0 || perimetroM > 0) && (
          <div>
            <span className="font-semibold text-slate-500">Área / Perím.:</span>{" "}
            {formatearArea(areaM2)} / {formatearDistancia(perimetroM)}
          </div>
        )}
        {cfg.metadatos.gps && ficha && (
          <div className="font-mono">
            <span className="font-sans font-semibold text-slate-500">GPS:</span>{" "}
            {ficha.lat != null && ficha.lon != null
              ? `${ficha.lat.toFixed(6)}, ${ficha.lon.toFixed(6)}`
              : "—"}
          </div>
        )}
        {cfg.metadatos.tecnico && (
          <div><span className="font-semibold text-slate-500">Técnico:</span> ________________</div>
        )}
        {cfg.metadatos.vigencia && (
          <div><span className="font-semibold text-slate-500">Vigencia:</span> 15 días</div>
        )}
      </section>

      {/* Bloques ordenables */}
      <div className="flex flex-col gap-3">
        {cfg.bloques
          .filter((b) => b.visible)
          .sort((a, b) => a.orden - b.orden)
          .map((bloque) => {
            if (bloque.tipo === "resumen_ejecutivo") {
              return (
                <section key={bloque.id} className="border border-slate-200 p-2">
                  <h4 className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                    {bloque.titulo}
                  </h4>
                  {ficha ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
                      <div><b>Elemento:</b> {ficha.nombre}</div>
                      <div><b>Tipo:</b> {ficha.tipo_nombre}</div>
                      <div><b>Estado:</b> {ficha.estado_label}</div>
                      <div>
                        <b>Puertos:</b> {ficha.resumen_puertos.libres}/{ficha.resumen_puertos.total} libres
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-3 text-[10px]">
                      <span><b>Ítems BOM:</b> {lineas.length}</span>
                      <span><b>Moneda:</b> {moneda}</span>
                      <span><b>Subtotal:</b> {subtotal.toFixed(2)} {moneda}</span>
                      <span><b>Total:</b> {total.toFixed(2)} {moneda}</span>
                    </div>
                  )}
                </section>
              )
            }

            if (bloque.tipo === "tabla_bom_costos" || bloque.tipo === "tabla_materiales_tecnico_sin_precios") {
              const showPrices = bloque.tipo === "tabla_bom_costos" && bloque.mostrarPrecios !== false
              return (
                <section key={bloque.id}>
                  <h4 className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                    {bloque.titulo}
                  </h4>
                  {ficha && bloque.tipo === "tabla_materiales_tecnico_sin_precios" ? (
                    <table className="w-full border-collapse border border-slate-300 text-[9.5px]">
                      <thead>
                        <tr className="bg-slate-100">
                          <th className="border border-slate-300 px-1.5 py-1 text-left">Cable</th>
                          <th className="border border-slate-300 px-1.5 py-1 text-center">Lado</th>
                          <th className="border border-slate-300 px-1.5 py-1 text-right">Reserva (m)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ficha.cables.length === 0 ? (
                          <tr><td colSpan={3} className="border border-slate-300 p-1.5 text-center text-slate-500">Sin cables vinculados</td></tr>
                        ) : (
                          ficha.cables.map((c) => (
                            <tr key={`${c.id}-${c.lado}`}>
                              <td className="border border-slate-300 px-1.5 py-1">{c.nombre}</td>
                              <td className="border border-slate-300 px-1.5 py-1 text-center font-mono">{c.lado}</td>
                              <td className="border border-slate-300 px-1.5 py-1 text-right font-mono">{c.reserva_m.toFixed(1)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  ) : (
                    <table className="w-full border-collapse border border-slate-300 text-[9.5px]">
                      <thead>
                        <tr className="bg-slate-100">
                          <th className="border border-slate-300 px-1.5 py-1 text-left">SKU</th>
                          <th className="border border-slate-300 px-1.5 py-1 text-left">Descripción</th>
                          <th className="border border-slate-300 px-1.5 py-1 text-center">Und.</th>
                          <th className="border border-slate-300 px-1.5 py-1 text-right">Cant.</th>
                          {showPrices && (
                            <>
                              <th className="border border-slate-300 px-1.5 py-1 text-right">P. Unit.</th>
                              <th className="border border-slate-300 px-1.5 py-1 text-right">Subtotal</th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {lineas.length === 0 ? (
                          <tr>
                            <td colSpan={showPrices ? 6 : 4} className="border border-slate-300 p-1.5 text-center text-slate-500">
                              Sin materiales cargados
                            </td>
                          </tr>
                        ) : (
                          lineas.map((l, idx) => (
                            <tr key={`${l.sku_snapshot}-${idx}`}>
                              <td className="border border-slate-300 px-1.5 py-1 font-mono">{l.sku_snapshot}</td>
                              <td className="border border-slate-300 px-1.5 py-1">{l.nombre_snapshot}</td>
                              <td className="border border-slate-300 px-1.5 py-1 text-center">{l.unidad_snapshot}</td>
                              <td className="border border-slate-300 px-1.5 py-1 text-right font-mono">{l.cantidad_final.toFixed(2)}</td>
                              {showPrices && (
                                <>
                                  <td className="border border-slate-300 px-1.5 py-1 text-right font-mono">{l.precio_unitario_snapshot.toFixed(4)}</td>
                                  <td className="border border-slate-300 px-1.5 py-1 text-right font-mono font-semibold">{l.subtotal_visualizacion.toFixed(2)}</td>
                                </>
                              )}
                            </tr>
                          ))
                        )}
                      </tbody>
                      {showPrices && (
                        <tfoot>
                          <tr className="bg-slate-50 font-mono">
                            <td colSpan={5} className="border border-slate-300 px-1.5 py-1 text-right font-semibold">
                              Subtotal / Imp ({impuestoPct}%) / TOTAL ({moneda})
                            </td>
                            <td className="border border-slate-300 px-1.5 py-1 text-right font-bold">
                              {total.toFixed(2)}
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  )}
                </section>
              )
            }

            if (bloque.tipo === "desglose_elementos") {
              const entries = Object.entries(resumenConteos)
              return (
                <section key={bloque.id} className="border border-slate-200 p-2">
                  <h4 className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                    {bloque.titulo}
                  </h4>
                  <div className="flex flex-wrap gap-2 text-[10px]">
                    {entries.length === 0 ? (
                      <span className="text-slate-500">Sin conteo de elementos.</span>
                    ) : (
                      entries.map(([k, v]) => (
                        <span key={k} className="border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono">
                          {k}: <b>{v}</b>
                        </span>
                      ))
                    )}
                  </div>
                </section>
              )
            }

            if (bloque.tipo === "croquis_mapa_o_diagrama") {
              return (
                <section key={bloque.id}>
                  <h4 className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                    {bloque.titulo}
                  </h4>
                  <CroquisCanvas titulo={bloque.titulo} ficha={ficha} resumenConteos={resumenConteos} />
                </section>
              )
            }

            if (bloque.tipo === "matriz_puertos_fusiones") {
              return (
                <section key={bloque.id}>
                  <h4 className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                    {bloque.titulo}
                  </h4>
                  {ficha ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[9.5px]">
                      <div className="border border-slate-200 p-1.5">
                        <div className="font-semibold mb-1">Dispositivos / Splitters ({ficha.dispositivos.length})</div>
                        {ficha.dispositivos.map((d) => (
                          <div key={d.id} className="font-mono">
                            {d.tipo} {d.division} {d.serie ? `(${d.serie})` : ""} · {d.estado}
                          </div>
                        ))}
                      </div>
                      <div className="border border-slate-200 p-1.5">
                        <div className="font-semibold mb-1">Empalmes / Fusiones ({ficha.empalmes.length})</div>
                        {ficha.empalmes.slice(0, 12).map((e) => (
                          <div key={e.id} className="font-mono">
                            Slot {e.slot ?? "-"} · {e.tipo} · {e.etiqueta || `F${e.fibra_a_id}↔F${e.fibra_b_id ?? "-"}`}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="border border-slate-200 p-2 text-[10px] text-slate-500">
                      Disponible en fichas de campo de Caja, Manga o Armario.
                    </div>
                  )}
                </section>
              )
            }

            if (bloque.tipo === "checklist_campo") {
              return (
                <section key={bloque.id} className="border border-slate-200 p-2">
                  <h4 className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                    {bloque.titulo}
                  </h4>
                  <ul className="space-y-1 text-[10px]">
                    {checklistItems.map((item, i) => {
                      const done = Boolean(checklistEstado?.[i])
                      return (
                        <li key={`${item}-${i}`} className="flex items-center gap-2">
                          <span className="inline-flex h-3 w-3 items-center justify-center border border-slate-500 text-[8px] font-bold">
                            {done ? "X" : ""}
                          </span>
                          <span>{item}</span>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              )
            }

            if (bloque.tipo === "notas_terminos") {
              return (
                <section key={bloque.id} className="border border-slate-200 bg-slate-50 p-2 text-[9.5px] text-slate-700">
                  <h4 className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                    {bloque.titulo}
                  </h4>
                  <div>{notasExtra || cfg.notas || "—"}</div>
                </section>
              )
            }

            if (bloque.tipo === "firmas" && cfg.firmas.habilitado) {
              return (
                <section key={bloque.id} className="grid grid-cols-2 gap-8 pt-6 text-center text-[9.5px]">
                  <div className="border-t border-slate-400 pt-1">{cfg.firmas.izquierda}</div>
                  <div className="border-t border-slate-400 pt-1">{cfg.firmas.derecha}</div>
                </section>
              )
            }

            return null
          })}
      </div>

      {/* Pie + QR opcional */}
      <footer className="mt-4 pt-2 border-t border-slate-200 flex items-end justify-between gap-4">
        <div className="text-[9px] text-slate-500 space-y-0.5">
          {cfg.piePagina && <div>{cfg.piePagina}</div>}
          {empresa?.pie_legal && <div>{empresa.pie_legal}</div>}
        </div>
        {cfg.qr.habilitado && (
          <QrCanvas payload={`${folio}|${proyectoNombre}|${fechaTexto}`} label={cfg.qr.etiqueta} />
        )}
      </footer>
    </article>
  )
}
