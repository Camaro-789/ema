import type {
  BomCalculoDto,
  CotizacionDto,
  CotizacionLineaDto,
  DocumentoPlantillaDto,
  EmpresaPerfilDto,
  FichaElementoDto,
  InsumoCategoriaDto,
  InsumoDto,
  InsumoPrecioDto,
  MonedaTasaDto,
  PlantillaConfigJson,
  ReglaConsumoDto,
  TipoDocumentoPlantilla,
} from './types'

async function reqJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  })
  const data = (await res.json().catch(() => ({}))) as { detail?: string }
  if (!res.ok) {
    throw new Error(data.detail || `Error HTTP ${res.status}`)
  }
  return data as T
}

export const costosApi = {
  getEmpresa: () => reqJson<EmpresaPerfilDto>('/api/costos/empresa'),
  saveEmpresa: (body: Omit<EmpresaPerfilDto, 'id' | 'tenant_id'>) =>
    reqJson<EmpresaPerfilDto>('/api/costos/empresa', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  seedMvp: () =>
    reqJson<{
      categorias_creadas: number
      insumos_creados: number
      reglas_creadas: number
      tasas_creadas: number
    }>('/api/costos/seed-mvp', { method: 'POST' }),

  listTasas: () => reqJson<MonedaTasaDto[]>('/api/costos/tasas'),
  createTasa: (body: { moneda_origen: string; moneda_destino: string; tasa: number; fuente?: string; activa?: boolean }) =>
    reqJson<MonedaTasaDto>('/api/costos/tasas', { method: 'POST', body: JSON.stringify(body) }),
  updateTasa: (id: number, body: { moneda_origen: string; moneda_destino: string; tasa: number; fuente?: string; activa?: boolean }) =>
    reqJson<MonedaTasaDto>(`/api/costos/tasas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteTasa: (id: number) =>
    reqJson<{ ok: boolean }>(`/api/costos/tasas/${id}`, { method: 'DELETE' }),

  listCategorias: () => reqJson<InsumoCategoriaDto[]>('/api/costos/categorias'),
  createCategoria: (body: { codigo: string; nombre: string; orden?: number; activa?: boolean }) =>
    reqJson<InsumoCategoriaDto>('/api/costos/categorias', { method: 'POST', body: JSON.stringify(body) }),
  updateCategoria: (id: number, body: { codigo: string; nombre: string; orden?: number; activa?: boolean }) =>
    reqJson<InsumoCategoriaDto>(`/api/costos/categorias/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteCategoria: (id: number) =>
    reqJson<{ ok: boolean }>(`/api/costos/categorias/${id}`, { method: 'DELETE' }),

  listInsumos: (categoriaId?: number) =>
    reqJson<InsumoDto[]>(categoriaId ? `/api/costos/insumos?categoria_id=${categoriaId}` : '/api/costos/insumos'),
  createInsumo: (body: {
    categoria_id: number | null
    sku: string
    nombre: string
    descripcion?: string
    foto_url?: string
    referencia_url?: string
    proveedor?: string
    unidad_base: string
    unidad_compra: string
    factor_conversion: number
    activo?: boolean
    precio_compra?: number
    moneda?: string
    observaciones_precio?: string
  }) => reqJson<InsumoDto>('/api/costos/insumos', { method: 'POST', body: JSON.stringify(body) }),
  updateInsumo: (id: number, body: {
    categoria_id: number | null
    sku: string
    nombre: string
    descripcion?: string
    foto_url?: string
    referencia_url?: string
    proveedor?: string
    unidad_base: string
    unidad_compra: string
    factor_conversion: number
    activo?: boolean
  }) => reqJson<InsumoDto>(`/api/costos/insumos/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteInsumo: (id: number) =>
    reqJson<{ ok: boolean }>(`/api/costos/insumos/${id}`, { method: 'DELETE' }),
  listPrecios: (insumoId: number) =>
    reqJson<InsumoPrecioDto[]>(`/api/costos/insumos/${insumoId}/precios`),
  addPrecio: (insumoId: number, body: { moneda: string; precio_compra: number; observaciones?: string }) =>
    reqJson<InsumoPrecioDto>(`/api/costos/insumos/${insumoId}/precios`, { method: 'POST', body: JSON.stringify(body) }),

  listReglas: (proyectoId?: number | null) =>
    reqJson<ReglaConsumoDto[]>(proyectoId ? `/api/costos/reglas?proyecto_id=${proyectoId}` : '/api/costos/reglas'),
  createRegla: (body: {
    nombre: string
    objetivo_categoria: string
    objetivo_tipo_id: number | null
    insumo_id: number
    base_calculo: string
    cantidad_por_base: number
    etiqueta_aplicacion?: string
    merma_pct?: number
    aplica_estado?: string
    activo?: boolean
  }) => reqJson<ReglaConsumoDto>('/api/costos/reglas', { method: 'POST', body: JSON.stringify(body) }),
  updateRegla: (id: number, body: {
    nombre: string
    objetivo_categoria: string
    objetivo_tipo_id: number | null
    insumo_id: number
    base_calculo: string
    cantidad_por_base: number
    etiqueta_aplicacion?: string
    merma_pct?: number
    aplica_estado?: string
    activo?: boolean
  }) => reqJson<ReglaConsumoDto>(`/api/costos/reglas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteRegla: (id: number) =>
    reqJson<{ ok: boolean }>(`/api/costos/reglas/${id}`, { method: 'DELETE' }),

  listPlantillas: (tipoDocumento?: TipoDocumentoPlantilla) =>
    reqJson<DocumentoPlantillaDto[]>(
      tipoDocumento ? `/api/costos/plantillas?tipo_documento=${tipoDocumento}` : '/api/costos/plantillas'
    ),
  createPlantilla: (body: {
    tipo_documento: TipoDocumentoPlantilla
    nombre: string
    predeterminada: boolean
    config_json: PlantillaConfigJson
  }) => reqJson<DocumentoPlantillaDto>('/api/costos/plantillas', { method: 'POST', body: JSON.stringify(body) }),
  updatePlantilla: (id: number, body: {
    tipo_documento: TipoDocumentoPlantilla
    nombre: string
    predeterminada: boolean
    config_json: PlantillaConfigJson
  }) => reqJson<DocumentoPlantillaDto>(`/api/costos/plantillas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deletePlantilla: (id: number) =>
    reqJson<{ ok: boolean }>(`/api/costos/plantillas/${id}`, { method: 'DELETE' }),

  getFicha: (elementoId: number) =>
    reqJson<FichaElementoDto>(`/api/costos/fichas/${elementoId}`),

  calcularBom: (body: {
    proyecto_id: number
    poligono_geojson: { type: 'Polygon'; coordinates: number[][][] }
    alcance: 'todo' | 'solo_pendientes'
    merma_global_pct: number
    moneda: string
    tasa_override?: number | null
    impuesto_pct: number
  }) => reqJson<BomCalculoDto>('/api/costos/cotizaciones/calcular', { method: 'POST', body: JSON.stringify(body) }),

  listCotizaciones: (proyectoId?: number | null) =>
    reqJson<CotizacionDto[]>(proyectoId ? `/api/costos/cotizaciones?proyecto_id=${proyectoId}` : '/api/costos/cotizaciones'),
  getCotizacion: (id: number) =>
    reqJson<CotizacionDto>(`/api/costos/cotizaciones/${id}`),
  createCotizacion: (body: {
    proyecto_id: number
    titulo: string
    codigo?: string
    estado?: string
    poligono_geojson: { type: 'Polygon'; coordinates: number[][][] } | null
    area_m2: number
    perimetro_m: number
    alcance_filtro: string
    merma_global_pct: number
    moneda_visualizacion: string
    tasa_snapshot: Record<string, number>
    impuesto_pct: number
    resumen_poligono_json: Record<string, unknown>
    plantilla_id: number | null
    notas: string
    lineas: CotizacionLineaDto[]
  }) => reqJson<CotizacionDto>('/api/costos/cotizaciones', { method: 'POST', body: JSON.stringify(body) }),
  deleteCotizacion: (id: number) =>
    reqJson<{ ok: boolean }>(`/api/costos/cotizaciones/${id}`, { method: 'DELETE' }),
}
