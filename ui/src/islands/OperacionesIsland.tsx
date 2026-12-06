import React, { useState, useEffect } from "react"
import { WindowShell } from "@/components/ui/window-shell"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import {
  Clock,
  AlertTriangle,
  CheckSquare,
  Plus,
  Trash2,
  Check,
} from "lucide-react"

export type OpsCategory = "pendientes" | "fallas" | "tareas"

interface OpsItem {
  id: string
  text: string
  done: boolean
  createdAt: string
}

interface OpsStore {
  pendientes: OpsItem[]
  fallas: OpsItem[]
  tareas: OpsItem[]
}

const DEFAULT_STORE: OpsStore = {
  pendientes: [
    { id: "p1", text: "Tender fibra óptica tramo Av. Principal - Calle 4", done: false, createdAt: "Hoy" },
    { id: "p2", text: "Certificar potencia óptica en Caja NAP-01", done: false, createdAt: "Hoy" },
  ],
  fallas: [
    { id: "f1", text: "Avería en enlace Troncal 1 (Atenuación detectada -27 dBm)", done: false, createdAt: "Hoy" },
  ],
  tareas: [
    { id: "t1", text: "Cuadrilla 1: Fusionar Manga 01 en poste POST-002", done: false, createdAt: "Hoy" },
  ],
}

interface OperacionesIslandProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialTab: OpsCategory
  projectId: number | null
  projectName: string
}

export const OperacionesIsland: React.FC<OperacionesIslandProps> = ({
  open,
  onOpenChange,
  initialTab,
  projectId,
  projectName,
}) => {
  const [activeTab, setActiveTab] = useState<OpsCategory>(initialTab)
  const [store, setStore] = useState<OpsStore>(DEFAULT_STORE)
  const [newText, setNewText] = useState("")

  const storageKey = `mapolt_ops_v2_proj_${projectId ?? "global"}`

  useEffect(() => {
    setActiveTab(initialTab)
  }, [initialTab, open])

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey)
      if (saved) {
        setStore(JSON.parse(saved))
      } else {
        setStore(DEFAULT_STORE)
      }
    } catch {
      setStore(DEFAULT_STORE)
    }
  }, [storageKey])

  const persist = (next: OpsStore) => {
    setStore(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      // ignore quota errors
    }
  }

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = newText.trim()
    if (!clean) return
    const item: OpsItem = {
      id: `${Date.now()}`,
      text: clean,
      done: false,
      createdAt: new Date().toLocaleDateString("es-VE"),
    }
    persist({
      ...store,
      [activeTab]: [item, ...store[activeTab]],
    })
    setNewText("")
  }

  const toggleItem = (cat: OpsCategory, id: string) => {
    persist({
      ...store,
      [cat]: store[cat].map((it) => (it.id === id ? { ...it, done: !it.done } : it)),
    })
  }

  const deleteItem = (cat: OpsCategory, id: string) => {
    persist({
      ...store,
      [cat]: store[cat].filter((it) => it.id !== id),
    })
  }

  const renderList = (cat: OpsCategory) => {
    const items = store[cat]
    if (items.length === 0) {
      return (
        <div className="py-8 text-center text-xs text-[#64748b] border border-dashed border-[#e3e3e3] bg-[#fafafa]">
          No hay registros en esta categoría.
        </div>
      )
    }
    return (
      <div className="space-y-1.5 max-h-[280px] overflow-y-auto pr-1">
        {items.map((item) => (
          <div
            key={item.id}
            className={`flex items-center justify-between gap-2 px-3 py-2 border text-xs transition-colors ${
              item.done
                ? "bg-[#fafafa] border-[#e3e3e3] text-[#8f8f8f]"
                : "bg-white border-[#e3e3e3] text-[#141414] hover:border-[#0085c8]"
            }`}
          >
            <button
              type="button"
              onClick={() => toggleItem(cat, item.id)}
              className="flex items-center gap-2.5 text-left flex-1 bg-transparent border-0 p-0 cursor-pointer"
            >
              <span
                className={`w-4 h-4 flex items-center justify-center border shrink-0 ${
                  item.done
                    ? "bg-[#141414] border-[#141414] text-white"
                    : "bg-white border-[#cbd5e1]"
                }`}
              >
                {item.done && <Check className="w-3 h-3" />}
              </span>
              <span className={item.done ? "line-through" : "font-medium"}>
                {item.text}
              </span>
            </button>
            <span className="text-[10px] text-[#8f8f8f] font-mono shrink-0">
              {item.createdAt}
            </span>
            <button
              type="button"
              onClick={() => deleteItem(cat, item.id)}
              className="p-1 text-[#8f8f8f] hover:text-red-600 bg-transparent border-0 cursor-pointer"
              title="Eliminar registro"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    )
  }

  return (
    <WindowShell
      open={open}
      onClose={() => onOpenChange(false)}
      title="Gestión Operativa de Red"
      subtitle={`Proyecto: ${projectName || `#${projectId ?? "-"}`}`}
      backdrop={true}
      defaultWidth="600px"
      footerLeft={<span>Pendientes, fallas y tareas operativas de campo</span>}
    >
      {/* Pestañas */}
      <div className="p-4 bg-white overflow-y-auto">
          <Tabs
            value={activeTab}
            onValueChange={(v) => setActiveTab(v as OpsCategory)}
            className="w-full"
          >
            <TabsList className="w-full grid grid-cols-3 rounded-none bg-[#f1f5f9] p-1 border border-[#e3e3e3]">
              <TabsTrigger value="pendientes" className="rounded-none text-xs gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                <span>Pendientes ({store.pendientes.filter((i) => !i.done).length})</span>
              </TabsTrigger>
              <TabsTrigger value="fallas" className="rounded-none text-xs gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                <span>Fallas ({store.fallas.filter((i) => !i.done).length})</span>
              </TabsTrigger>
              <TabsTrigger value="tareas" className="rounded-none text-xs gap-1.5">
                <CheckSquare className="w-3.5 h-3.5 text-emerald-600" />
                <span>Tareas ({store.tareas.filter((i) => !i.done).length})</span>
              </TabsTrigger>
            </TabsList>

            <div className="mt-3">
              <TabsContent value="pendientes" className="m-0">
                {renderList("pendientes")}
              </TabsContent>
              <TabsContent value="fallas" className="m-0">
                {renderList("fallas")}
              </TabsContent>
              <TabsContent value="tareas" className="m-0">
                {renderList("tareas")}
              </TabsContent>
            </div>
          </Tabs>

          {/* Formulario de nueva entrada */}
          <form onSubmit={handleAdd} className="mt-3 pt-3 border-t border-[#e3e3e3] flex gap-2">
            <input
              type="text"
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder={`Agregar en ${activeTab}...`}
              className="flex-1 px-3 py-1.5 text-xs border border-[#d4d4d8] bg-white text-[#141414] focus:outline-none focus:border-[#0085c8]"
            />
            <Button
              type="submit"
              size="sm"
              className="rounded-none bg-[#141414] hover:bg-black text-white text-xs h-8 px-3 gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Agregar</span>
            </Button>
          </form>
        </div>
    </WindowShell>
  )
}
