import React, { useCallback, useEffect, useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { WindowShell } from "@/components/ui/window-shell"
import { EmpresaTab } from "@/components/costos/EmpresaTab"
import { InsumosTab } from "@/components/costos/InsumosTab"
import { PlantillasTab } from "@/components/costos/PlantillasTab"
import { ReglasTab } from "@/components/costos/ReglasTab"
import { TasasCategoriasTab } from "@/components/costos/TasasCategoriasTab"
import { useCanWrite } from "@/islands/useCanWrite"
import { costosApi } from "@/lib/costos/api"
import type {
  DocumentoPlantillaDto,
  EmpresaPerfilDto,
  InsumoCategoriaDto,
  InsumoDto,
  MonedaTasaDto,
  ReglaConsumoDto,
} from "@/lib/costos/types"
import {
  IconBuilding,
  IconCalculator,
  IconFileText,
  IconPackage,
  IconReceipt,
  IconSliders,
} from "@/lib/ui/icons"
import { showToast } from "@/lib/ui/toast"

export interface CatalogoInsumosIslandProps {
  open: boolean
  onClose: () => void
  projectId: number | null
  projectName: string
}

export const CatalogoInsumosIsland: React.FC<CatalogoInsumosIslandProps> = ({
  open,
  onClose,
  projectId,
  projectName,
}) => {
  const canWrite = useCanWrite()
  const [activeTab, setActiveTab] = useState("insumos")
  const [loading, setLoading] = useState(true)
  const [empresa, setEmpresa] = useState<EmpresaPerfilDto | null>(null)
  const [tasas, setTasas] = useState<MonedaTasaDto[]>([])
  const [categorias, setCategorias] = useState<InsumoCategoriaDto[]>([])
  const [insumos, setInsumos] = useState<InsumoDto[]>([])
  const [reglas, setReglas] = useState<ReglaConsumoDto[]>([])
  const [plantillas, setPlantillas] = useState<DocumentoPlantillaDto[]>([])

  const cargarTodo = useCallback(async () => {
    try {
      const [emp, ts, cats, ins, regs, pls] = await Promise.all([
        costosApi.getEmpresa(),
        costosApi.listTasas(),
        costosApi.listCategorias(),
        costosApi.listInsumos(),
        costosApi.listReglas(projectId),
        costosApi.listPlantillas(),
      ])
      setEmpresa(emp)
      setTasas(ts)
      setCategorias(cats)
      setInsumos(ins)
      setReglas(regs)
      setPlantillas(pls)
    } catch (err) {
      showToast((err as Error).message, "error")
    } finally {
      setLoading(false)
    }
  }, [projectId])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    const run = async () => {
      try {
        const [emp, ts, cats, ins, regs, pls] = await Promise.all([
          costosApi.getEmpresa(),
          costosApi.listTasas(),
          costosApi.listCategorias(),
          costosApi.listInsumos(),
          costosApi.listReglas(projectId),
          costosApi.listPlantillas(),
        ])
        if (cancelled) return
        setEmpresa(emp)
        setTasas(ts)
        setCategorias(cats)
        setInsumos(ins)
        setReglas(regs)
        setPlantillas(pls)
      } catch (err) {
        if (!cancelled) showToast((err as Error).message, "error")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [open, projectId])

  if (!open) return null

  return (
    <WindowShell
      open={open}
      onClose={onClose}
      eyebrow="Gestión comercial y técnica"
      title="Catálogo de Insumos y Costos"
      subtitle={`Multiempresa · Proyecto activo: ${projectName || (projectId ? `#${projectId}` : "sin seleccionar")}`}
      icon={<IconCalculator className="h-4 w-4 text-cyan-300" />}
      iconVariant="tile"
      defaultWidth="1120px"
      defaultHeight="680px"
      footerLeft={
        <span className="text-[11px] text-slate-500">
          {insumos.length} insumos · {reglas.length} reglas · {plantillas.length} plantillas
        </span>
      }
    >
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex flex-1 flex-col min-h-0">
        <div className="shrink-0 border-b border-slate-200 bg-slate-100 px-3 pt-2">
          <TabsList className="gap-1 flex-wrap bg-transparent">
            <TabsTrigger value="insumos" className="gap-1.5 text-xs">
              <IconPackage className="h-3.5 w-3.5" /> Insumos
            </TabsTrigger>
            <TabsTrigger value="reglas" className="gap-1.5 text-xs">
              <IconSliders className="h-3.5 w-3.5" /> Reglas de consumo
            </TabsTrigger>
            <TabsTrigger value="tasas" className="gap-1.5 text-xs">
              <IconReceipt className="h-3.5 w-3.5" /> Monedas y Categorías
            </TabsTrigger>
            <TabsTrigger value="empresa" className="gap-1.5 text-xs">
              <IconBuilding className="h-3.5 w-3.5" /> Perfil de empresa
            </TabsTrigger>
            <TabsTrigger value="plantillas" className="gap-1.5 text-xs">
              <IconFileText className="h-3.5 w-3.5" /> Plantillas
            </TabsTrigger>
          </TabsList>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3">
          {loading ? (
            <div className="p-6 text-center text-xs text-slate-500">Cargando catálogo...</div>
          ) : (
            <>
              <TabsContent value="insumos" className="m-0">
                <InsumosTab insumos={insumos} categorias={categorias} canWrite={canWrite} onRefresh={cargarTodo} />
              </TabsContent>
              <TabsContent value="reglas" className="m-0">
                <ReglasTab reglas={reglas} insumos={insumos} canWrite={canWrite} onRefresh={cargarTodo} />
              </TabsContent>
              <TabsContent value="tasas" className="m-0">
                <TasasCategoriasTab tasas={tasas} categorias={categorias} canWrite={canWrite} onRefresh={cargarTodo} />
              </TabsContent>
              <TabsContent value="empresa" className="m-0">
                {empresa && (
                  <EmpresaTab empresa={empresa} canWrite={canWrite} onSaved={setEmpresa} />
                )}
              </TabsContent>
              <TabsContent value="plantillas" className="m-0">
                <PlantillasTab plantillas={plantillas} empresa={empresa} canWrite={canWrite} onRefresh={cargarTodo} />
              </TabsContent>
            </>
          )}
        </div>
      </Tabs>
    </WindowShell>
  )
}
