import React, { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { costosApi } from "@/lib/costos/api"
import type { EmpresaPerfilDto } from "@/lib/costos/types"
import { IconSave } from "@/lib/ui/icons"
import { showToast } from "@/lib/ui/toast"

export interface EmpresaTabProps {
  empresa: EmpresaPerfilDto
  canWrite: boolean
  onSaved: (next: EmpresaPerfilDto) => void
}

export const EmpresaTab: React.FC<EmpresaTabProps> = ({ empresa, canWrite, onSaved }) => {
  const [form, setForm] = useState({
    razon_social: empresa.razon_social,
    documento_fiscal: empresa.documento_fiscal,
    direccion: empresa.direccion,
    telefono: empresa.telefono,
    correo: empresa.correo,
    web: empresa.web,
    logo_url: empresa.logo_url,
    color_corporativo: empresa.color_corporativo || "#09192d",
    pie_legal: empresa.pie_legal,
    moneda_base: empresa.moneda_base || "USD",
  })
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    setSaving(true)
    try {
      const saved = await costosApi.saveEmpresa(form)
      onSaved(saved)
      showToast("Perfil de empresa guardado", "success")
    } catch (err) {
      showToast((err as Error).message, "error")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <div className="md:col-span-2 grid grid-cols-1 gap-3 sm:grid-cols-2 border border-slate-200 bg-white p-3">
        <div className="sm:col-span-2">
          <Label className="text-[11px] font-semibold text-slate-600">Razón social</Label>
          <Input
            value={form.razon_social}
            disabled={!canWrite}
            onChange={(e) => setForm((p) => ({ ...p, razon_social: e.target.value }))}
            className="h-8 text-xs"
          />
        </div>
        <div>
          <Label className="text-[11px] font-semibold text-slate-600">Documento fiscal (RIF/NIT)</Label>
          <Input
            value={form.documento_fiscal}
            disabled={!canWrite}
            onChange={(e) => setForm((p) => ({ ...p, documento_fiscal: e.target.value }))}
            className="h-8 text-xs"
          />
        </div>
        <div>
          <Label className="text-[11px] font-semibold text-slate-600">Moneda base</Label>
          <Select
            value={form.moneda_base}
            disabled={!canWrite}
            onValueChange={(v) => setForm((p) => ({ ...p, moneda_base: v }))}
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="USD">USD</SelectItem>
              <SelectItem value="VES">VES</SelectItem>
              <SelectItem value="COP">COP</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-[11px] font-semibold text-slate-600">Teléfono</Label>
          <Input
            value={form.telefono}
            disabled={!canWrite}
            onChange={(e) => setForm((p) => ({ ...p, telefono: e.target.value }))}
            className="h-8 text-xs"
          />
        </div>
        <div>
          <Label className="text-[11px] font-semibold text-slate-600">Correo</Label>
          <Input
            value={form.correo}
            disabled={!canWrite}
            onChange={(e) => setForm((p) => ({ ...p, correo: e.target.value }))}
            className="h-8 text-xs"
          />
        </div>
        <div>
          <Label className="text-[11px] font-semibold text-slate-600">Sitio web</Label>
          <Input
            value={form.web}
            disabled={!canWrite}
            onChange={(e) => setForm((p) => ({ ...p, web: e.target.value }))}
            className="h-8 text-xs"
          />
        </div>
        <div>
          <Label className="text-[11px] font-semibold text-slate-600">Color corporativo</Label>
          <div className="flex items-center gap-2">
            <Input
              value={form.color_corporativo}
              disabled={!canWrite}
              onChange={(e) => setForm((p) => ({ ...p, color_corporativo: e.target.value }))}
              className="h-8 font-mono text-xs"
            />
            <span
              className="h-8 w-8 shrink-0 border border-slate-300"
              style={{ backgroundColor: form.color_corporativo || "#09192d" }}
            />
          </div>
        </div>
        <div className="sm:col-span-2">
          <Label className="text-[11px] font-semibold text-slate-600">URL o Data URL del logo</Label>
          <Input
            value={form.logo_url}
            disabled={!canWrite}
            placeholder="https://... o data:image/png;base64,..."
            onChange={(e) => setForm((p) => ({ ...p, logo_url: e.target.value }))}
            className="h-8 text-xs"
          />
        </div>
        <div className="sm:col-span-2">
          <Label className="text-[11px] font-semibold text-slate-600">Dirección</Label>
          <Textarea
            value={form.direccion}
            disabled={!canWrite}
            onChange={(e) => setForm((p) => ({ ...p, direccion: e.target.value }))}
            rows={2}
            className="text-xs"
          />
        </div>
        <div className="sm:col-span-2">
          <Label className="text-[11px] font-semibold text-slate-600">Pie legal de documentos</Label>
          <Textarea
            value={form.pie_legal}
            disabled={!canWrite}
            onChange={(e) => setForm((p) => ({ ...p, pie_legal: e.target.value }))}
            rows={2}
            className="text-xs"
          />
        </div>
        {canWrite && (
          <div className="sm:col-span-2 flex justify-end">
            <Button type="button" size="sm" onClick={() => void handleSave()} disabled={saving} className="gap-1.5">
              <IconSave className="h-3.5 w-3.5" />
              {saving ? "Guardando..." : "Guardar perfil"}
            </Button>
          </div>
        )}
      </div>

      <div className="border border-slate-200 bg-slate-50 p-3 flex flex-col gap-2">
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
          Vista previa encabezado
        </div>
        <div
          className="border border-slate-300 bg-white p-3"
          style={{ borderTop: `4px solid ${form.color_corporativo || "#09192d"}` }}
        >
          {form.logo_url ? (
            <img src={form.logo_url} alt="Logo" className="mb-2 max-h-12 object-contain" />
          ) : null}
          <div className="text-sm font-bold text-slate-900">{form.razon_social || "Empresa FTTH"}</div>
          {form.documento_fiscal && (
            <div className="font-mono text-[10px] text-slate-600">{form.documento_fiscal}</div>
          )}
          <div className="mt-1 text-[10px] text-slate-500">
            {[form.telefono, form.correo, form.web].filter(Boolean).join(" · ")}
          </div>
        </div>
      </div>
    </div>
  )
}
