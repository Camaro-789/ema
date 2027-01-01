export type TipoDocumentoPlantilla =
  | 'cotizacion'
  | 'lista_materiales'
  | 'ficha_caja'
  | 'ficha_manga'
  | 'ficha_armario'
  | 'informe_zona'

export interface EmpresaPerfilDto {
  id: number
  tenant_id: number
  razon_social: string
  documento_fiscal: string
  direccion: string
  telefono: string
  correo: string
  web: string
  logo_url: string
  color_corporativo: string
  pie_legal: string
  moneda_base: string
}

export interface MonedaTasaDto {
  id: number
  moneda_origen: string
  moneda_destino: string
  tasa: number
  fuente: string
  activa: boolean
  vigente_desde: string | null
  vigente_hasta: string | null
}

export interface InsumoCategoriaDto {
  id: number
  codigo: string
  nombre: string
  orden: number
  activa: boolean
}

export interface InsumoPrecioDto {
  id: number
  insumo_id: number
  moneda: string
  precio_compra: number
  precio_base: number
  vigente_desde: string | null
  vigente_hasta: string | null
  observaciones: string
}

export interface InsumoDto {
  id: number
  categoria_id: number | null
  categoria_nombre: string
  sku: string
  nombre: string
  descripcion: string
  foto_url: string
  referencia_url: string
  proveedor: string
  unidad_base: string
  unidad_compra: string
  factor_conversion: number
  activo: boolean
  precio_vigente: InsumoPrecioDto | null
}

export interface ReglaConsumoDto {
  id: number
  nombre: string
  objetivo_categoria: string
  objetivo_tipo_id: number | null
  objetivo_tipo_nombre?: string | null
  insumo_id: number
  insumo_sku: string
  insumo_nombre: string
  base_calculo: string
  cantidad_por_base: number
  etiqueta_aplicacion: string
  merma_pct: number
  aplica_estado: string
  activo: boolean
}

export interface PlantillaBloque {
  id: string
  tipo: string
  titulo: string
  visible: boolean
  orden: number
  mostrarPrecios?: boolean
}

export interface PlantillaConfigJson {
  encabezado: {
    mostrarLogo: boolean
    mostrarDatosFiscales: boolean
    mostrarFolio: boolean
    mostrarFecha: boolean
    tituloDocumento: string
  }
  metadatos: {
    proyecto: boolean
    cliente: boolean
    areaPerimetro: boolean
    gps: boolean
    tecnico: boolean
    vigencia: boolean
  }
  bloques: PlantillaBloque[]
  firmas: {
    habilitado: boolean
    izquierda: string
    derecha: string
  }
  qr: {
    habilitado: boolean
    etiqueta: string
  }
  piePagina: string
  notas: string
  checklist: string[]
}

export interface DocumentoPlantillaDto {
  id: number
  tipo_documento: TipoDocumentoPlantilla
  nombre: string
  predeterminada: boolean
  config_json: PlantillaConfigJson
  actualizado_en: string | null
}

export interface CotizacionLineaDto {
  id?: number
  insumo_id: number | null
  categoria_snapshot: string
  sku_snapshot: string
  nombre_snapshot: string
  unidad_snapshot: string
  cantidad_base: number
  merma_pct: number
  cantidad_final: number
  precio_unitario_snapshot: number
  moneda_origen: string
  subtotal_visualizacion: number
  origen_regla_json: Record<string, string | number | boolean | null | undefined>
  es_manual: boolean
  orden: number
}

export interface BomGrupoDto {
  categoria: string
  subtotal: number
  lineas: CotizacionLineaDto[]
}

export interface BomCableDetalleDto {
  id: number
  nombre: string
  tipo_id: number | null
  tipo_nombre: string
  metros_dentro: number
  metros_completos: number
}

export interface BomCalculoDto {
  proyecto_id: number
  area_m2: number
  perimetro_m: number
  alcance_filtro: string
  merma_global_pct: number
  moneda_visualizacion: string
  tasa_snapshot: Record<string, number>
  subtotal: number
  impuesto_pct: number
  total: number
  resumen_poligono_json: {
    conteo_por_categoria: Record<string, number>
    cables_metros_dentro: number
    cables_metros_completos: number
    cables_detalle: BomCableDetalleDto[]
  }
  lineas: CotizacionLineaDto[]
  por_categoria: BomGrupoDto[]
}

export interface CotizacionDto {
  id: number
  proyecto_id: number
  codigo: string
  version: number
  titulo: string
  estado: string
  poligono_geojson: { type: string; coordinates: number[][][] } | null
  area_m2: number
  perimetro_m: number
  alcance_filtro: string
  merma_global_pct: number
  moneda_visualizacion: string
  tasa_snapshot: Record<string, number>
  subtotal: number
  impuesto_pct: number
  total: number
  resumen_poligono_json: {
    conteo_por_categoria?: Record<string, number>
    cables_metros_dentro?: number
    cables_metros_completos?: number
    cables_detalle?: BomCableDetalleDto[]
  }
  plantilla_id: number | null
  notas: string
  creado_por: string
  creado_en: string | null
  lineas?: CotizacionLineaDto[]
}

export interface FichaElementoDto {
  elemento_id: number
  proyecto_id: number
  categoria: string
  tipo_documento: TipoDocumentoPlantilla
  nombre: string
  tipo_nombre: string
  estado: string
  estado_label: string
  lat: number | null
  lon: number | null
  cables: Array<{ id: number; nombre: string; lado: string; reserva_m: number }>
  dispositivos: Array<{
    id: number
    tipo: string
    serie: string
    division: string
    puertos_in: number
    puertos_out: number
    atenuacion_db: number | null
    estado: string
  }>
  puertos: Array<{
    id: number
    dispositivo_id: number
    direccion: string
    puerto_no: number
    tipo_conector: string
    estado: string
    etiqueta: string
  }>
  empalmes: Array<{
    id: number
    slot: number | null
    tipo: string
    etiqueta: string
    fibra_a_id: number
    fibra_b_id: number | null
  }>
  resumen_puertos: {
    total: number
    libres: number
    ocupados: number
    reservados: number
  }
  checklist_defecto: string[]
}

export interface CotizacionOpenPayload {
  proyectoId: number | null
  proyectoNombre: string
  poligono: { type: 'Polygon'; coordinates: number[][][] } | null
  areaM2: number
  perimetroM: number
  totalElementos: number
}

export interface FichaCampoOpenPayload {
  elementoId: number
  categoria?: string
  nombre?: string
}
