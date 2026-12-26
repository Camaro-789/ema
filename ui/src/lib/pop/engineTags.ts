/**
 * engineTags.ts
 * Resolución de etiquetas y badges visuales para equipos del Armario (POP v25).
 * Migrado desde `frontend/js/pop/v25-nativo-engine.js` a TypeScript estricto.
 */
import { legacyContext } from '@/lib/legacy/registry'
import { currentProject } from '@/lib/project/currentProject'
import { domEl } from './engineDom'

export interface TagCatalogItem {
  nombre?: string
  color?: string
}

export interface TaggedEntityLike {
  estado?: string | null
  etiqueta?: string | null
  etiquetas?: string[] | null
  etiquetas_colores?: Record<string, string> | null
  cable_tipo?: {
    etiquetas_colores?: Record<string, string> | null
  } | null
  propiedades?: {
    etiqueta?: string | null
    etiquetas?: string[] | null
    etiquetas_colores?: Record<string, string> | null
  } | null
}

interface PopTagsStore {
  _mapaColoresEtiquetas?: Map<string, string>
  _catalogoEtiquetas?: TagCatalogItem[]
  __cargandoEtiquetasEngine?: boolean
}

function getStore(): PopTagsStore {
  return legacyContext.pop as PopTagsStore
}

export function getEqTags(e: TaggedEntityLike | null | undefined): string[] {
  if (!e) return []
  const set = new Set<string>()
  if (Array.isArray(e.etiquetas)) {
    e.etiquetas.forEach((t) => {
      if (typeof t === 'string' && t.trim()) set.add(t.trim())
    })
  }
  if (typeof e.etiqueta === 'string' && e.etiqueta.trim()) {
    set.add(e.etiqueta.trim())
  }
  if (e.propiedades) {
    if (Array.isArray(e.propiedades.etiquetas)) {
      e.propiedades.etiquetas.forEach((t) => {
        if (typeof t === 'string' && t.trim()) set.add(t.trim())
      })
    }
    if (typeof e.propiedades.etiqueta === 'string' && e.propiedades.etiqueta.trim()) {
      set.add(e.propiedades.etiqueta.trim())
    }
  }
  return [...set]
}

export function registrarColorEtiqueta(nombre: string | null | undefined, color: string | null | undefined): void {
  if (!nombre || !color) return
  const store = getStore()
  const mapa = store._mapaColoresEtiquetas || (store._mapaColoresEtiquetas = new Map<string, string>())
  mapa.set(String(nombre).trim().toLowerCase(), color)
}

export async function cargarCatalogoEtiquetasEngine(onUpdate?: () => void): Promise<void> {
  try {
    const pid = currentProject.getId() || 1
    const res = await fetch(`/api/etiquetas?proyecto_id=${pid}`)
    if (res.ok) {
      const list = (await res.json()) as TagCatalogItem[]
      const store = getStore()
      store._catalogoEtiquetas = list
      const mapa = store._mapaColoresEtiquetas || (store._mapaColoresEtiquetas = new Map<string, string>())
      list.forEach((e) => {
        if (e.nombre && e.color) {
          mapa.set(String(e.nombre).trim().toLowerCase(), e.color)
        }
      })
      onUpdate?.()
    }
  } catch {
    // catálogo no disponible
  }
}

export function getTagColor(
  name: string | null | undefined,
  entity?: TaggedEntityLike | null,
  onUpdate?: () => void
): string {
  if (!name) return '#0284c7'
  const norm = String(name).trim().toLowerCase()
  if (entity) {
    if (entity.etiquetas_colores?.[name]) return entity.etiquetas_colores[name]
    if (entity.etiquetas_colores?.[norm]) return entity.etiquetas_colores[norm]
    if (entity.cable_tipo?.etiquetas_colores?.[name]) return entity.cable_tipo.etiquetas_colores[name]
    if (entity.cable_tipo?.etiquetas_colores?.[norm]) return entity.cable_tipo.etiquetas_colores[norm]
    if (entity.propiedades?.etiquetas_colores?.[name]) return entity.propiedades.etiquetas_colores[name]
  }
  const store = getStore()
  const mapa = store._mapaColoresEtiquetas
  if (mapa?.has(norm)) {
    return mapa.get(norm) || '#0284c7'
  }
  const list = store._catalogoEtiquetas
  if (Array.isArray(list)) {
    const found = list.find((x) => (x.nombre || '').trim().toLowerCase() === norm)
    if (found?.color) {
      mapa?.set(norm, found.color)
      return found.color
    }
  }
  if ((!mapa || mapa.size === 0) && !store.__cargandoEtiquetasEngine) {
    store.__cargandoEtiquetasEngine = true
    void cargarCatalogoEtiquetasEngine(onUpdate).finally(() => {
      store.__cargandoEtiquetasEngine = false
    })
  }
  return '#0284c7'
}

export function eqTagsNodes(
  e: TaggedEntityLike | null | undefined,
  onUpdate?: () => void
): HTMLElement[] {
  const tags = getEqTags(e)
  if (!tags.length) return []
  return tags.map((t) => {
    const col = getTagColor(t, e, onUpdate)
    return domEl(
      'span',
      {
        class: 'eqtag',
        title: `Etiqueta: ${t}`,
        style:
          'display:inline-flex;align-items:center;gap:4.5px;background:#ffffff;border:1px solid #cbd5e1;padding:2px 7px;border-radius:6px;margin:1px;box-shadow:0 1px 2px rgba(0,0,0,0.05);',
      },
      domEl('span', {
        style: `width:7px;height:7px;border-radius:50%;background:${col};display:inline-block;flex-shrink:0;`,
      }),
      domEl('span', { style: 'color:#0f172a;font-size:9.5px;font-weight:700;', text: t })
    )
  })
}

export function eqBadgesNodes(
  e: TaggedEntityLike | null | undefined,
  onUpdate?: () => void
): HTMLElement[] {
  const estado = e?.estado || 'Implementado'
  return [
    ...eqTagsNodes(e, onUpdate),
    domEl('span', { class: `est e-${estado.replace(/\s/g, '')}`, text: estado }),
  ]
}

export function eqMeta(e: TaggedEntityLike | null | undefined): string {
  const estado = e?.estado || 'Implementado'
  const tags = getEqTags(e)
  return `${estado}${tags.length ? ` · ${tags.join(', ')}` : ''}`
}
