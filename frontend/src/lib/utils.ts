import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Normaliza etiquetas provenientes de propiedades_instancia o GeoJSON.
 * Filtra serializaciones vacías como "[]", "[ ]", "null", "undefined" y duplicados.
 */
export function normalizeTags(raw: unknown): string[] {
  if (!raw) return []

  let items: unknown[] = []

  if (Array.isArray(raw)) {
    items = raw
  } else if (typeof raw === "string") {
    const trimmed = raw.trim()
    if (!trimmed || trimmed === "[]" || trimmed === "null" || trimmed === "undefined") {
      return []
    }
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      try {
        const parsed = JSON.parse(trimmed)
        if (Array.isArray(parsed)) {
          items = parsed
        }
      } catch {
        items = trimmed
          .slice(1, -1)
          .split(",")
          .map((s) => s.replace(/^["']|["']$/g, "").trim())
      }
    } else {
      items = trimmed.split(",")
    }
  }

  const seen = new Set<string>()
  const result: string[] = []
  for (const item of items) {
    if (typeof item !== "string" && typeof item !== "number") continue
    const clean = String(item).replace(/^["'[\]]+|["'[\]]+$/g, "").trim()
    if (!clean || clean === "[]" || clean === "null" || clean === "undefined") continue
    if (!seen.has(clean)) {
      seen.add(clean)
      result.push(clean)
    }
  }
  return result
}
