/**
 * iconos.ts
 * Fuente única de íconos SVG para los tipos de infraestructura FTTH.
 * Migrado desde `frontend/js/ftth-iconos.js` a TypeScript estricto.
 */

const ICONOS: Readonly<Record<string, string>> = Object.freeze({
  poste: 'poste.svg',
  cajanap: 'cajanap.svg',
  manga: 'manga.svg',
  ducto: 'ducto.svg',
  luminaria: 'luminaria.svg',
  odf: 'odf.svg',
  olt: 'olt.svg',
  splitter: 'splitter.svg',
  armario: 'armario.svg',
  cables: 'cables.svg',
  switches: 'switches.svg',
  fusion: 'fusion.svg',
  reserva: 'reserva.svg',
  cliente: 'cliente.svg',
})

const ALIAS: Readonly<Record<string, string>> = Object.freeze({
  post: 'poste',
  postes: 'poste',
  caja: 'cajanap',
  cajas: 'cajanap',
  nap: 'cajanap',
  'caja-nap': 'cajanap',
  caja_nap: 'cajanap',
  cable: 'cables',
  fibra: 'cables',
  fibras: 'cables',
  switch: 'switches',
  inmueble: 'cliente',
  abonado: 'cliente',
  clientes: 'cliente',
})

function appBase(): string {
  return window.location?.origin ? `${window.location.origin}/` : '/'
}

function normalizar(categoria: string | null | undefined): string {
  const key = String(categoria || '').toLowerCase().trim()
  if (ICONOS[key]) return key
  if (ALIAS[key]) return ALIAS[key]
  return 'poste'
}

function url(categoria: string | null | undefined): string {
  return `${appBase()}assets/icons/${ICONOS[normalizar(categoria)]}`
}

function cargarParaMapa(size = 64): Promise<Record<string, ImageData>> {
  const cats = Object.keys(ICONOS)
  const tareas = cats.map(
    (cat) =>
      new Promise<{ cat: string; imageData: ImageData | null }>((resolve) => {
        const u = url(cat)
        fetch(u)
          .then((r) => {
            if (!r.ok) throw new Error(`HTTP ${r.status}`)
            return r.text()
          })
          .then((svgText) => {
            const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' })
            const blobUrl = URL.createObjectURL(blob)
            const img = new Image()
            img.onload = () => {
              try {
                const canvas = document.createElement('canvas')
                canvas.width = size
                canvas.height = size
                const ctx = canvas.getContext('2d')
                if (!ctx) {
                  URL.revokeObjectURL(blobUrl)
                  resolve({ cat, imageData: null })
                  return
                }
                ctx.drawImage(img, 0, 0, size, size)
                const imageData = ctx.getImageData(0, 0, size, size)
                URL.revokeObjectURL(blobUrl)
                resolve({ cat, imageData })
              } catch (e) {
                console.warn('FTTHIconos: no se pudo rasterizar canvas para', cat, e)
                URL.revokeObjectURL(blobUrl)
                resolve({ cat, imageData: null })
              }
            }
            img.onerror = () => {
              console.warn('FTTHIconos: error cargando imagen Blob para', cat)
              URL.revokeObjectURL(blobUrl)
              resolve({ cat, imageData: null })
            }
            img.src = blobUrl
          })
          .catch((err) => {
            console.warn('FTTHIconos: fetch falló para', cat, err)
            resolve({ cat, imageData: null })
          })
      })
  )

  return Promise.all(tareas).then((resultados) => {
    const out: Record<string, ImageData> = {}
    resultados.forEach((r) => {
      if (r.imageData) out[r.cat] = r.imageData
    })
    return out
  })
}

function _generarCuadradoSDF(size = 32): ImageData | null {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const img = ctx.createImageData(size, size)
  const d = img.data

  const half = size / 2
  const halfExtent = 10
  const corner = 3
  const spread = 4

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = Math.abs(x + 0.5 - half) - (halfExtent - corner)
      const py = Math.abs(y + 0.5 - half) - (halfExtent - corner)
      const fuera = Math.hypot(Math.max(px, 0), Math.max(py, 0))
      const dentro = Math.min(Math.max(px, py), 0)
      const dist = fuera + dentro - corner
      let a = 0.5 - dist / spread
      if (a < 0) a = 0
      else if (a > 1) a = 1
      const i = (y * size + x) * 4
      d[i] = 255
      d[i + 1] = 255
      d[i + 2] = 255
      d[i + 3] = Math.round(a * 255)
    }
  }

  ctx.putImageData(img, 0, 0)
  return ctx.getImageData(0, 0, size, size)
}

interface MapWithImages {
  hasImage?: (id: string) => boolean
  removeImage?: (id: string) => void
  addImage?: (id: string, image: ImageData, options?: { sdf?: boolean }) => void
}

function registrarEnMapa(map: MapWithImages | null | undefined, onReady?: () => void): void {
  if (!map || typeof map.addImage !== 'function') {
    onReady?.()
    return
  }

  try {
    if (map.hasImage?.('ftth-ico-poste')) {
      try {
        map.removeImage?.('ftth-ico-poste')
      } catch {
        // noop
      }
    }
    if (!map.hasImage || !map.hasImage('ftth-shape-square')) {
      const sdf = _generarCuadradoSDF(32)
      if (sdf) map.addImage('ftth-shape-square', sdf, { sdf: true })
    }
  } catch (e) {
    console.warn('FTTHIconos: no se pudo registrar ftth-shape-square:', e)
  }

  void cargarParaMapa().then((imagenes) => {
    Object.keys(imagenes).forEach((cat) => {
      if (cat === 'poste') return
      const id = `ftth-ico-${cat}`
      try {
        if (!map.hasImage || !map.hasImage(id)) {
          map.addImage?.(id, imagenes[cat])
        }
      } catch (e) {
        console.warn('FTTHIconos: addImage falló para', cat, e)
      }
    })
    try {
      onReady?.()
    } catch (e) {
      console.warn('FTTHIconos: los íconos quedaron registrados, pero onReady falló:', e)
    }
  })
}

export const FTTHIconos = {
  ICONOS,
  normalizar,
  url,
  cargarParaMapa,
  registrarEnMapa,
}
