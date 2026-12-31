/**
 * engineStorage.ts
 * Persistencia local por armario (waypoints, bandejas ODF cerradas y layout) para POP v25.
 */

export function readStorageJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function writeStorageJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // storage no disponible o lleno
  }
}

export function loadWaypointsFor(aid: string): Record<string, unknown> {
  const data = readStorageJson<Record<string, unknown>>(`popDynWaypoints2_${aid}`, {})
  return data && typeof data === 'object' ? data : {}
}

export function saveWaypointsFor(aid: string, waypoints: Record<string, unknown>): void {
  writeStorageJson(`popDynWaypoints2_${aid}`, waypoints)
}

export function loadBandejasFor(aid: string): Set<string> {
  const arr = readStorageJson<string[]>(`popDynBandejas_${aid}`, [])
  return new Set(Array.isArray(arr) ? arr : [])
}

export function saveBandejasFor(aid: string, bandejas: Set<string>): void {
  writeStorageJson(`popDynBandejas_${aid}`, Array.from(bandejas))
}

export function loadDynLayoutFor(aid: string): Record<string, unknown> | null {
  const data = readStorageJson<Record<string, unknown> | null>(`popDynLayout_${aid}`, null)
  return data && typeof data === 'object' ? data : null
}

export function saveDynLayoutFor(aid: string, layout: Record<string, unknown>): void {
  writeStorageJson(`popDynLayout_${aid}`, layout)
}
