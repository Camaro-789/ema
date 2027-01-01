"""API multiempresa para Catálogo de Insumos, Costos, Plantillas, Cotizaciones y Fichas."""
from __future__ import annotations

from datetime import datetime
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.domain import costos as dom
from app.domain.costos_xlsx import generar_xlsx_cotizacion
from app.models.costos import (
    Cotizacion,
    CotizacionLinea,
    DocumentoPlantilla,
    EmpresaPerfil,
    Insumo,
    InsumoCategoria,
    InsumoPrecio,
    MonedaTasa,
    ReglaConsumo,
)
from app.models.ftth_models import FtthTipo
from app.tenant import elemento_del_tenant, proyecto_del_tenant, tenant_de
from app.auth import usuario_actual

router = APIRouter(prefix="/api/costos", tags=["costos"])


# ── Esquemas Pydantic ────────────────────────────────────────────────────────

class EmpresaPerfilIn(BaseModel):
    razon_social: str = "Empresa FTTH"
    documento_fiscal: str = ""
    direccion: str = ""
    telefono: str = ""
    correo: str = ""
    web: str = ""
    logo_url: str = ""
    color_corporativo: str = "#09192d"
    pie_legal: str = ""
    moneda_base: str = "USD"


class MonedaTasaIn(BaseModel):
    moneda_origen: str
    moneda_destino: str
    tasa: float = Field(gt=0)
    fuente: str = "manual"
    activa: bool = True


class InsumoCategoriaIn(BaseModel):
    codigo: str
    nombre: str
    orden: int = 0
    activa: bool = True


class InsumoIn(BaseModel):
    categoria_id: Optional[int] = None
    sku: str
    nombre: str
    descripcion: str = ""
    foto_url: str = ""
    referencia_url: str = ""
    proveedor: str = ""
    unidad_base: str = "und"
    unidad_compra: str = "und"
    factor_conversion: float = Field(default=1.0, gt=0)
    activo: bool = True
    precio_compra: Optional[float] = None
    moneda: str = "USD"
    observaciones_precio: str = ""


class InsumoPrecioIn(BaseModel):
    moneda: str = "USD"
    precio_compra: float = Field(ge=0)
    observaciones: str = ""


class ReglaConsumoIn(BaseModel):
    nombre: str
    objetivo_categoria: str
    objetivo_tipo_id: Optional[int] = None
    insumo_id: int
    base_calculo: str = "por_unidad"
    cantidad_por_base: float = Field(gt=0)
    etiqueta_aplicacion: str = ""
    merma_pct: float = Field(default=0.0, ge=0)
    aplica_estado: str = "todos"
    activo: bool = True


class PlantillaIn(BaseModel):
    tipo_documento: str
    nombre: str
    predeterminada: bool = False
    config_json: dict[str, Any] = Field(default_factory=dict)


class CalcularBomIn(BaseModel):
    proyecto_id: int
    poligono_geojson: dict[str, Any]
    alcance: str = "todo"
    merma_global_pct: float = Field(default=0.0, ge=0)
    moneda: str = "USD"
    tasa_override: Optional[float] = Field(default=None, gt=0)
    impuesto_pct: float = Field(default=0.0, ge=0)


class CotizacionLineaIn(BaseModel):
    insumo_id: Optional[int] = None
    categoria_snapshot: str = "General"
    sku_snapshot: str = ""
    nombre_snapshot: str
    unidad_snapshot: str = "und"
    cantidad_base: float = Field(ge=0)
    merma_pct: float = Field(default=0.0, ge=0)
    cantidad_final: Optional[float] = Field(default=None, ge=0)
    precio_unitario_snapshot: float = Field(ge=0)
    moneda_origen: str = "USD"
    subtotal_visualizacion: Optional[float] = Field(default=None, ge=0)
    origen_regla_json: dict[str, Any] = Field(default_factory=dict)
    es_manual: bool = False
    orden: int = 0


class CotizacionCreateIn(BaseModel):
    proyecto_id: int
    titulo: str = "Cotización de zona"
    codigo: Optional[str] = None
    estado: str = "borrador"
    poligono_geojson: Optional[dict[str, Any]] = None
    area_m2: float = 0.0
    perimetro_m: float = 0.0
    alcance_filtro: str = "todo"
    merma_global_pct: float = 0.0
    moneda_visualizacion: str = "USD"
    tasa_snapshot: dict[str, Any] = Field(default_factory=dict)
    impuesto_pct: float = 0.0
    resumen_poligono_json: dict[str, Any] = Field(default_factory=dict)
    plantilla_id: Optional[int] = None
    notas: str = ""
    lineas: list[CotizacionLineaIn] = Field(default_factory=list)


# ── Serializadores ───────────────────────────────────────────────────────────

def _ser_empresa(e: EmpresaPerfil) -> dict[str, Any]:
    return {
        "id": e.id,
        "tenant_id": e.tenant_id,
        "razon_social": e.razon_social,
        "documento_fiscal": e.documento_fiscal,
        "direccion": e.direccion,
        "telefono": e.telefono,
        "correo": e.correo,
        "web": e.web,
        "logo_url": e.logo_url,
        "color_corporativo": e.color_corporativo,
        "pie_legal": e.pie_legal,
        "moneda_base": e.moneda_base,
    }


def _ser_tasa(t: MonedaTasa) -> dict[str, Any]:
    return {
        "id": t.id,
        "moneda_origen": t.moneda_origen,
        "moneda_destino": t.moneda_destino,
        "tasa": float(t.tasa),
        "fuente": t.fuente,
        "activa": bool(t.activa),
        "vigente_desde": t.vigente_desde.isoformat() if t.vigente_desde else None,
        "vigente_hasta": t.vigente_hasta.isoformat() if t.vigente_hasta else None,
    }


def _ser_cat(c: InsumoCategoria) -> dict[str, Any]:
    return {
        "id": c.id,
        "codigo": c.codigo,
        "nombre": c.nombre,
        "orden": int(c.orden or 0),
        "activa": bool(c.activa),
    }


def _ser_precio(p: InsumoPrecio) -> dict[str, Any]:
    return {
        "id": p.id,
        "insumo_id": p.insumo_id,
        "moneda": p.moneda,
        "precio_compra": float(p.precio_compra),
        "precio_base": float(p.precio_base),
        "vigente_desde": p.vigente_desde.isoformat() if p.vigente_desde else None,
        "vigente_hasta": p.vigente_hasta.isoformat() if p.vigente_hasta else None,
        "observaciones": p.observaciones,
    }


def _ser_insumo(ins: Insumo) -> dict[str, Any]:
    vigente = dom.precio_vigente_insumo(ins)
    return {
        "id": ins.id,
        "categoria_id": ins.categoria_id,
        "categoria_nombre": ins.categoria.nombre if ins.categoria else "General",
        "sku": ins.sku,
        "nombre": ins.nombre,
        "descripcion": ins.descripcion,
        "foto_url": ins.foto_url,
        "referencia_url": ins.referencia_url,
        "proveedor": ins.proveedor,
        "unidad_base": ins.unidad_base,
        "unidad_compra": ins.unidad_compra,
        "factor_conversion": float(ins.factor_conversion or 1.0),
        "activo": bool(ins.activo),
        "precio_vigente": _ser_precio(vigente) if vigente else None,
    }


def _ser_regla(r: ReglaConsumo, tipos_map: dict[int, str] | None = None) -> dict[str, Any]:
    tipo_nombre = None
    if r.objetivo_tipo_id is not None and tipos_map:
        tipo_nombre = tipos_map.get(r.objetivo_tipo_id)
    return {
        "id": r.id,
        "nombre": r.nombre,
        "objetivo_categoria": r.objetivo_categoria,
        "objetivo_tipo_id": r.objetivo_tipo_id,
        "objetivo_tipo_nombre": tipo_nombre,
        "insumo_id": r.insumo_id,
        "insumo_sku": r.insumo.sku if r.insumo else "",
        "insumo_nombre": r.insumo.nombre if r.insumo else "",
        "base_calculo": r.base_calculo,
        "cantidad_por_base": float(r.cantidad_por_base),
        "etiqueta_aplicacion": r.etiqueta_aplicacion,
        "merma_pct": float(r.merma_pct or 0.0),
        "aplica_estado": r.aplica_estado,
        "activo": bool(r.activo),
    }


def _ser_plantilla(p: DocumentoPlantilla) -> dict[str, Any]:
    return {
        "id": p.id,
        "tipo_documento": p.tipo_documento,
        "nombre": p.nombre,
        "predeterminada": bool(p.predeterminada),
        "config_json": p.config_json or dom.plantilla_config_defecto(p.tipo_documento),
        "actualizado_en": p.actualizado_en.isoformat() if p.actualizado_en else None,
    }


def _ser_linea(l: CotizacionLinea) -> dict[str, Any]:
    return {
        "id": l.id,
        "insumo_id": l.insumo_id,
        "categoria_snapshot": l.categoria_snapshot,
        "sku_snapshot": l.sku_snapshot,
        "nombre_snapshot": l.nombre_snapshot,
        "unidad_snapshot": l.unidad_snapshot,
        "cantidad_base": float(l.cantidad_base),
        "merma_pct": float(l.merma_pct),
        "cantidad_final": float(l.cantidad_final),
        "precio_unitario_snapshot": float(l.precio_unitario_snapshot),
        "moneda_origen": l.moneda_origen,
        "subtotal_visualizacion": float(l.subtotal_visualizacion),
        "origen_regla_json": l.origen_regla_json or {},
        "es_manual": bool(l.es_manual),
        "orden": int(l.orden or 0),
    }


def _ser_cotizacion(c: Cotizacion, con_lineas: bool = False) -> dict[str, Any]:
    out = {
        "id": c.id,
        "proyecto_id": c.proyecto_id,
        "codigo": c.codigo,
        "version": int(c.version or 1),
        "titulo": c.titulo,
        "estado": c.estado,
        "poligono_geojson": c.poligono_geojson,
        "area_m2": float(c.area_m2 or 0.0),
        "perimetro_m": float(c.perimetro_m or 0.0),
        "alcance_filtro": c.alcance_filtro,
        "merma_global_pct": float(c.merma_global_pct or 0.0),
        "moneda_visualizacion": c.moneda_visualizacion,
        "tasa_snapshot": c.tasa_snapshot or {},
        "subtotal": float(c.subtotal or 0.0),
        "impuesto_pct": float(c.impuesto_pct or 0.0),
        "total": float(c.total or 0.0),
        "resumen_poligono_json": c.resumen_poligono_json or {},
        "plantilla_id": c.plantilla_id,
        "notas": c.notas or "",
        "creado_por": c.creado_por or "",
        "creado_en": c.creado_en.isoformat() if c.creado_en else None,
    }
    if con_lineas:
        out["lineas"] = [_ser_linea(l) for l in c.lineas]
    return out


# ── Perfil de empresa y seed MVP ─────────────────────────────────────────────

@router.get("/empresa", summary="Perfil corporativo del tenant")
def obtener_empresa(db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    return _ser_empresa(dom.asegurar_empresa_perfil(db, tenant_de(usuario)))


@router.put("/empresa", summary="Actualizar perfil corporativo del tenant")
def actualizar_empresa(payload: EmpresaPerfilIn, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    perfil = dom.asegurar_empresa_perfil(db, tenant_de(usuario))
    for k, v in payload.model_dump().items():
        setattr(perfil, k, v.upper() if k == "moneda_base" else v)
    db.commit()
    db.refresh(perfil)
    return _ser_empresa(perfil)


@router.post("/seed-mvp", summary="Cargar catálogo, tasas, plantillas y reglas MVP")
def cargar_seed_mvp(db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    return dom.seed_mvp_costos(db, tenant_de(usuario))


# ── Monedas y tasas ──────────────────────────────────────────────────────────

@router.get("/tasas", summary="Listar tasas de cambio del tenant")
def listar_tasas(db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    filas = (
        db.query(MonedaTasa)
        .filter(MonedaTasa.tenant_id == tenant_de(usuario))
        .order_by(MonedaTasa.id.desc())
        .all()
    )
    return [_ser_tasa(f) for f in filas]


@router.post("/tasas", summary="Crear tasa de cambio")
def crear_tasa(payload: MonedaTasaIn, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    t = MonedaTasa(
        tenant_id=tenant_de(usuario),
        moneda_origen=payload.moneda_origen.upper().strip(),
        moneda_destino=payload.moneda_destino.upper().strip(),
        tasa=payload.tasa,
        fuente=payload.fuente,
        activa=payload.activa,
    )
    db.add(t)
    db.commit()
    db.refresh(t)
    return _ser_tasa(t)


@router.put("/tasas/{tasa_id}", summary="Actualizar tasa de cambio")
def actualizar_tasa(tasa_id: int, payload: MonedaTasaIn, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    t = db.query(MonedaTasa).filter(MonedaTasa.id == tasa_id, MonedaTasa.tenant_id == tenant_de(usuario)).first()
    if not t:
        raise HTTPException(status_code=404, detail="Tasa no encontrada.")
    t.moneda_origen = payload.moneda_origen.upper().strip()
    t.moneda_destino = payload.moneda_destino.upper().strip()
    t.tasa = payload.tasa
    t.fuente = payload.fuente
    t.activa = payload.activa
    db.commit()
    db.refresh(t)
    return _ser_tasa(t)


@router.delete("/tasas/{tasa_id}", summary="Eliminar tasa de cambio")
def eliminar_tasa(tasa_id: int, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    t = db.query(MonedaTasa).filter(MonedaTasa.id == tasa_id, MonedaTasa.tenant_id == tenant_de(usuario)).first()
    if not t:
        raise HTTPException(status_code=404, detail="Tasa no encontrada.")
    db.delete(t)
    db.commit()
    return {"ok": True}


# ── Categorías de insumos ────────────────────────────────────────────────────

@router.get("/categorias", summary="Listar categorías de insumos")
def listar_categorias(db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    filas = (
        db.query(InsumoCategoria)
        .filter(InsumoCategoria.tenant_id == tenant_de(usuario))
        .order_by(InsumoCategoria.orden.asc(), InsumoCategoria.nombre.asc())
        .all()
    )
    return [_ser_cat(c) for c in filas]


@router.post("/categorias", summary="Crear categoría de insumo")
def crear_categoria(payload: InsumoCategoriaIn, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    tid = tenant_de(usuario)
    codigo = payload.codigo.strip().lower()
    dup = db.query(InsumoCategoria).filter(InsumoCategoria.tenant_id == tid, InsumoCategoria.codigo == codigo).first()
    if dup:
        raise HTTPException(status_code=409, detail="Ya existe una categoría con ese código.")
    cat = InsumoCategoria(tenant_id=tid, codigo=codigo, nombre=payload.nombre.strip(), orden=payload.orden, activa=payload.activa)
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return _ser_cat(cat)


@router.put("/categorias/{cat_id}", summary="Actualizar categoría de insumo")
def actualizar_categoria(cat_id: int, payload: InsumoCategoriaIn, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    cat = db.query(InsumoCategoria).filter(InsumoCategoria.id == cat_id, InsumoCategoria.tenant_id == tenant_de(usuario)).first()
    if not cat:
        raise HTTPException(status_code=404, detail="Categoría no encontrada.")
    cat.codigo = payload.codigo.strip().lower()
    cat.nombre = payload.nombre.strip()
    cat.orden = payload.orden
    cat.activa = payload.activa
    db.commit()
    db.refresh(cat)
    return _ser_cat(cat)


@router.delete("/categorias/{cat_id}", summary="Eliminar categoría de insumo")
def eliminar_categoria(cat_id: int, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    cat = db.query(InsumoCategoria).filter(InsumoCategoria.id == cat_id, InsumoCategoria.tenant_id == tenant_de(usuario)).first()
    if not cat:
        raise HTTPException(status_code=404, detail="Categoría no encontrada.")
    db.delete(cat)
    db.commit()
    return {"ok": True}


# ── Insumos y precios históricos ─────────────────────────────────────────────

@router.get("/insumos", summary="Listar insumos del tenant")
def listar_insumos(
    categoria_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
):
    q = db.query(Insumo).filter(Insumo.tenant_id == tenant_de(usuario))
    if categoria_id is not None:
        q = q.filter(Insumo.categoria_id == categoria_id)
    filas = q.order_by(Insumo.nombre.asc()).all()
    return [_ser_insumo(i) for i in filas]


@router.post("/insumos", summary="Crear insumo y precio inicial opcional")
def crear_insumo(payload: InsumoIn, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    tid = tenant_de(usuario)
    sku = payload.sku.strip().upper()
    dup = db.query(Insumo).filter(Insumo.tenant_id == tid, Insumo.sku == sku).first()
    if dup:
        raise HTTPException(status_code=409, detail="Ya existe un insumo con ese SKU.")
    if payload.categoria_id is not None:
        cat = db.query(InsumoCategoria).filter(InsumoCategoria.id == payload.categoria_id, InsumoCategoria.tenant_id == tid).first()
        if not cat:
            raise HTTPException(status_code=404, detail="Categoría no encontrada.")
    ins = Insumo(
        tenant_id=tid,
        categoria_id=payload.categoria_id,
        sku=sku,
        nombre=payload.nombre.strip(),
        descripcion=payload.descripcion,
        foto_url=payload.foto_url,
        referencia_url=payload.referencia_url,
        proveedor=payload.proveedor,
        unidad_base=payload.unidad_base.strip(),
        unidad_compra=payload.unidad_compra.strip(),
        factor_conversion=payload.factor_conversion,
        activo=payload.activo,
    )
    db.add(ins)
    db.flush()
    if payload.precio_compra is not None and payload.precio_compra >= 0:
        p_base = round(payload.precio_compra / max(payload.factor_conversion, 0.0001), 6)
        db.add(
            InsumoPrecio(
                tenant_id=tid,
                insumo_id=ins.id,
                moneda=payload.moneda.upper().strip(),
                precio_compra=payload.precio_compra,
                precio_base=p_base,
                observaciones=payload.observaciones_precio or "Precio inicial",
            )
        )
    db.commit()
    db.refresh(ins)
    return _ser_insumo(ins)


@router.put("/insumos/{insumo_id}", summary="Actualizar insumo")
def actualizar_insumo(insumo_id: int, payload: InsumoIn, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    tid = tenant_de(usuario)
    ins = db.query(Insumo).filter(Insumo.id == insumo_id, Insumo.tenant_id == tid).first()
    if not ins:
        raise HTTPException(status_code=404, detail="Insumo no encontrado.")
    if payload.categoria_id is not None:
        cat = db.query(InsumoCategoria).filter(InsumoCategoria.id == payload.categoria_id, InsumoCategoria.tenant_id == tid).first()
        if not cat:
            raise HTTPException(status_code=404, detail="Categoría no encontrada.")
    ins.categoria_id = payload.categoria_id
    ins.sku = payload.sku.strip().upper()
    ins.nombre = payload.nombre.strip()
    ins.descripcion = payload.descripcion
    ins.foto_url = payload.foto_url
    ins.referencia_url = payload.referencia_url
    ins.proveedor = payload.proveedor
    ins.unidad_base = payload.unidad_base.strip()
    ins.unidad_compra = payload.unidad_compra.strip()
    ins.factor_conversion = payload.factor_conversion
    ins.activo = payload.activo
    db.commit()
    db.refresh(ins)
    return _ser_insumo(ins)


@router.delete("/insumos/{insumo_id}", summary="Eliminar insumo")
def eliminar_insumo(insumo_id: int, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    ins = db.query(Insumo).filter(Insumo.id == insumo_id, Insumo.tenant_id == tenant_de(usuario)).first()
    if not ins:
        raise HTTPException(status_code=404, detail="Insumo no encontrado.")
    db.delete(ins)
    db.commit()
    return {"ok": True}


@router.get("/insumos/{insumo_id}/precios", summary="Histórico inmutable de precios")
def listar_precios_insumo(insumo_id: int, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    tid = tenant_de(usuario)
    ins = db.query(Insumo).filter(Insumo.id == insumo_id, Insumo.tenant_id == tid).first()
    if not ins:
        raise HTTPException(status_code=404, detail="Insumo no encontrado.")
    filas = (
        db.query(InsumoPrecio)
        .filter(InsumoPrecio.insumo_id == insumo_id, InsumoPrecio.tenant_id == tid)
        .order_by(InsumoPrecio.id.desc())
        .all()
    )
    return [_ser_precio(p) for p in filas]


@router.post("/insumos/{insumo_id}/precios", summary="Registrar nuevo precio vigente (histórico)")
def agregar_precio_insumo(insumo_id: int, payload: InsumoPrecioIn, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    tid = tenant_de(usuario)
    ins = db.query(Insumo).filter(Insumo.id == insumo_id, Insumo.tenant_id == tid).first()
    if not ins:
        raise HTTPException(status_code=404, detail="Insumo no encontrado.")
    ahora = datetime.utcnow()
    previos = (
        db.query(InsumoPrecio)
        .filter(InsumoPrecio.insumo_id == insumo_id, InsumoPrecio.tenant_id == tid, InsumoPrecio.vigente_hasta.is_(None))
        .all()
    )
    for prev in previos:
        prev.vigente_hasta = ahora
    p_base = round(payload.precio_compra / max(float(ins.factor_conversion or 1.0), 0.0001), 6)
    nuevo = InsumoPrecio(
        tenant_id=tid,
        insumo_id=insumo_id,
        moneda=payload.moneda.upper().strip(),
        precio_compra=payload.precio_compra,
        precio_base=p_base,
        vigente_desde=ahora,
        observaciones=payload.observaciones,
    )
    db.add(nuevo)
    db.commit()
    db.refresh(nuevo)
    return _ser_precio(nuevo)


# ── Reglas de consumo ────────────────────────────────────────────────────────

@router.get("/reglas", summary="Listar reglas de consumo")
def listar_reglas(
    proyecto_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
):
    tid = tenant_de(usuario)
    tipos_map: dict[int, str] = {}
    if proyecto_id is not None:
        proyecto_del_tenant(db, proyecto_id, usuario)
        tipos_map = {t.id: t.nombre_id for t in db.query(FtthTipo).filter(FtthTipo.proyecto_id == proyecto_id).all()}
    filas = (
        db.query(ReglaConsumo)
        .filter(ReglaConsumo.tenant_id == tid)
        .order_by(ReglaConsumo.objetivo_categoria.asc(), ReglaConsumo.objetivo_tipo_id.desc(), ReglaConsumo.id.asc())
        .all()
    )
    return [_ser_regla(r, tipos_map) for r in filas]


@router.post("/reglas", summary="Crear regla de consumo")
def crear_regla(payload: ReglaConsumoIn, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    tid = tenant_de(usuario)
    ins = db.query(Insumo).filter(Insumo.id == payload.insumo_id, Insumo.tenant_id == tid).first()
    if not ins:
        raise HTTPException(status_code=404, detail="Insumo no encontrado.")
    r = ReglaConsumo(
        tenant_id=tid,
        nombre=payload.nombre.strip(),
        objetivo_categoria=dom.normalizar_categoria_ftth(payload.objetivo_categoria),
        objetivo_tipo_id=payload.objetivo_tipo_id,
        insumo_id=payload.insumo_id,
        base_calculo=payload.base_calculo,
        cantidad_por_base=payload.cantidad_por_base,
        etiqueta_aplicacion=payload.etiqueta_aplicacion,
        merma_pct=payload.merma_pct,
        aplica_estado=payload.aplica_estado,
        activo=payload.activo,
    )
    db.add(r)
    db.commit()
    db.refresh(r)
    return _ser_regla(r)


@router.put("/reglas/{regla_id}", summary="Actualizar regla de consumo")
def actualizar_regla(regla_id: int, payload: ReglaConsumoIn, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    tid = tenant_de(usuario)
    r = db.query(ReglaConsumo).filter(ReglaConsumo.id == regla_id, ReglaConsumo.tenant_id == tid).first()
    if not r:
        raise HTTPException(status_code=404, detail="Regla no encontrada.")
    ins = db.query(Insumo).filter(Insumo.id == payload.insumo_id, Insumo.tenant_id == tid).first()
    if not ins:
        raise HTTPException(status_code=404, detail="Insumo no encontrado.")
    r.nombre = payload.nombre.strip()
    r.objetivo_categoria = dom.normalizar_categoria_ftth(payload.objetivo_categoria)
    r.objetivo_tipo_id = payload.objetivo_tipo_id
    r.insumo_id = payload.insumo_id
    r.base_calculo = payload.base_calculo
    r.cantidad_por_base = payload.cantidad_por_base
    r.etiqueta_aplicacion = payload.etiqueta_aplicacion
    r.merma_pct = payload.merma_pct
    r.aplica_estado = payload.aplica_estado
    r.activo = payload.activo
    db.commit()
    db.refresh(r)
    return _ser_regla(r)


@router.delete("/reglas/{regla_id}", summary="Eliminar regla de consumo")
def eliminar_regla(regla_id: int, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    r = db.query(ReglaConsumo).filter(ReglaConsumo.id == regla_id, ReglaConsumo.tenant_id == tenant_de(usuario)).first()
    if not r:
        raise HTTPException(status_code=404, detail="Regla no encontrada.")
    db.delete(r)
    db.commit()
    return {"ok": True}


# ── Plantillas de documentos ─────────────────────────────────────────────────

@router.get("/plantillas", summary="Listar plantillas de documentos")
def listar_plantillas(
    tipo_documento: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
):
    tid = tenant_de(usuario)
    dom.asegurar_plantillas_base(db, tid)
    q = db.query(DocumentoPlantilla).filter(DocumentoPlantilla.tenant_id == tid)
    if tipo_documento:
        q = q.filter(DocumentoPlantilla.tipo_documento == tipo_documento)
    filas = q.order_by(DocumentoPlantilla.tipo_documento.asc(), DocumentoPlantilla.predeterminada.desc(), DocumentoPlantilla.id.asc()).all()
    return [_ser_plantilla(p) for p in filas]


@router.post("/plantillas", summary="Crear plantilla de documento")
def crear_plantilla(payload: PlantillaIn, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    tid = tenant_de(usuario)
    if payload.tipo_documento not in dom.TIPOS_DOCUMENTO:
        raise HTTPException(status_code=400, detail="tipo_documento inválido.")
    if payload.predeterminada:
        db.query(DocumentoPlantilla).filter(
            DocumentoPlantilla.tenant_id == tid,
            DocumentoPlantilla.tipo_documento == payload.tipo_documento,
        ).update({"predeterminada": False})
    p = DocumentoPlantilla(
        tenant_id=tid,
        tipo_documento=payload.tipo_documento,
        nombre=payload.nombre.strip(),
        predeterminada=payload.predeterminada,
        config_json=payload.config_json or dom.plantilla_config_defecto(payload.tipo_documento),
    )
    db.add(p)
    db.commit()
    db.refresh(p)
    return _ser_plantilla(p)


@router.put("/plantillas/{plantilla_id}", summary="Actualizar plantilla de documento")
def actualizar_plantilla(plantilla_id: int, payload: PlantillaIn, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    tid = tenant_de(usuario)
    p = db.query(DocumentoPlantilla).filter(DocumentoPlantilla.id == plantilla_id, DocumentoPlantilla.tenant_id == tid).first()
    if not p:
        raise HTTPException(status_code=404, detail="Plantilla no encontrada.")
    if payload.tipo_documento not in dom.TIPOS_DOCUMENTO:
        raise HTTPException(status_code=400, detail="tipo_documento inválido.")
    if payload.predeterminada:
        db.query(DocumentoPlantilla).filter(
            DocumentoPlantilla.tenant_id == tid,
            DocumentoPlantilla.tipo_documento == payload.tipo_documento,
            DocumentoPlantilla.id != p.id,
        ).update({"predeterminada": False})
    p.tipo_documento = payload.tipo_documento
    p.nombre = payload.nombre.strip()
    p.predeterminada = payload.predeterminada
    p.config_json = payload.config_json or dom.plantilla_config_defecto(payload.tipo_documento)
    db.commit()
    db.refresh(p)
    return _ser_plantilla(p)


@router.delete("/plantillas/{plantilla_id}", summary="Eliminar plantilla de documento")
def eliminar_plantilla(plantilla_id: int, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    p = db.query(DocumentoPlantilla).filter(DocumentoPlantilla.id == plantilla_id, DocumentoPlantilla.tenant_id == tenant_de(usuario)).first()
    if not p:
        raise HTTPException(status_code=404, detail="Plantilla no encontrada.")
    db.delete(p)
    db.commit()
    return {"ok": True}


# ── Fichas de campo ──────────────────────────────────────────────────────────

@router.get("/fichas/{elemento_id}", summary="Datos reales para ficha de campo (Caja/Manga/Armario)")
def obtener_ficha_elemento(elemento_id: int, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    el = elemento_del_tenant(db, elemento_id, usuario)
    return dom.construir_ficha_elemento(db, el)


# ── Cotizaciones y cálculo BOM ───────────────────────────────────────────────

@router.post("/cotizaciones/calcular", summary="Calcular BOM recortado al polígono (sin guardar)")
def calcular_cotizacion_bom(payload: CalcularBomIn, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    proyecto_del_tenant(db, payload.proyecto_id, usuario)
    return dom.calcular_bom_poligono(
        db,
        tenant_de(usuario),
        payload.proyecto_id,
        payload.poligono_geojson,
        alcance=payload.alcance,
        merma_global_pct=payload.merma_global_pct,
        moneda=payload.moneda,
        tasa_override=payload.tasa_override,
        impuesto_pct=payload.impuesto_pct,
    )


@router.get("/cotizaciones", summary="Listar cotizaciones guardadas")
def listar_cotizaciones(
    proyecto_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
):
    tid = tenant_de(usuario)
    q = db.query(Cotizacion).filter(Cotizacion.tenant_id == tid)
    if proyecto_id is not None:
        proyecto_del_tenant(db, proyecto_id, usuario)
        q = q.filter(Cotizacion.proyecto_id == proyecto_id)
    filas = q.order_by(Cotizacion.id.desc()).all()
    return [_ser_cotizacion(c, con_lineas=False) for c in filas]


@router.post("/cotizaciones", summary="Guardar cotización con snapshot congelado e inmutable")
def crear_cotizacion(payload: CotizacionCreateIn, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    tid = tenant_de(usuario)
    proyecto_del_tenant(db, payload.proyecto_id, usuario)
    if payload.plantilla_id is not None:
        pl = db.query(DocumentoPlantilla).filter(DocumentoPlantilla.id == payload.plantilla_id, DocumentoPlantilla.tenant_id == tid).first()
        if not pl:
            raise HTTPException(status_code=404, detail="Plantilla no encontrada.")

    existentes_proy = db.query(Cotizacion).filter(Cotizacion.tenant_id == tid, Cotizacion.proyecto_id == payload.proyecto_id).count()
    codigo = (payload.codigo or f"COT-{payload.proyecto_id}-{existentes_proy + 1:03d}").strip()
    version = db.query(Cotizacion).filter(Cotizacion.tenant_id == tid, Cotizacion.codigo == codigo).count() + 1

    subtotal = 0.0
    lineas_orm: list[CotizacionLinea] = []
    for idx, li in enumerate(payload.lineas, start=1):
        cant_final = li.cantidad_final if li.cantidad_final is not None else round(li.cantidad_base * (1.0 + li.merma_pct / 100.0), 2)
        sub = li.subtotal_visualizacion if li.subtotal_visualizacion is not None else round(cant_final * li.precio_unitario_snapshot, 2)
        subtotal += sub
        lineas_orm.append(
            CotizacionLinea(
                tenant_id=tid,
                insumo_id=li.insumo_id,
                categoria_snapshot=li.categoria_snapshot,
                sku_snapshot=li.sku_snapshot,
                nombre_snapshot=li.nombre_snapshot,
                unidad_snapshot=li.unidad_snapshot,
                cantidad_base=li.cantidad_base,
                merma_pct=li.merma_pct,
                cantidad_final=cant_final,
                precio_unitario_snapshot=li.precio_unitario_snapshot,
                moneda_origen=li.moneda_origen.upper().strip(),
                subtotal_visualizacion=sub,
                origen_regla_json=li.origen_regla_json,
                es_manual=li.es_manual,
                orden=li.orden or idx,
            )
        )
    subtotal = round(subtotal, 2)
    total = round(subtotal * (1.0 + float(payload.impuesto_pct or 0.0) / 100.0), 2)

    cot = Cotizacion(
        tenant_id=tid,
        proyecto_id=payload.proyecto_id,
        codigo=codigo,
        version=version,
        titulo=payload.titulo.strip(),
        estado=payload.estado,
        poligono_geojson=payload.poligono_geojson,
        area_m2=payload.area_m2,
        perimetro_m=payload.perimetro_m,
        alcance_filtro=payload.alcance_filtro,
        merma_global_pct=payload.merma_global_pct,
        moneda_visualizacion=payload.moneda_visualizacion.upper().strip(),
        tasa_snapshot=payload.tasa_snapshot,
        subtotal=subtotal,
        impuesto_pct=payload.impuesto_pct,
        total=total,
        resumen_poligono_json=payload.resumen_poligono_json,
        plantilla_id=payload.plantilla_id,
        notas=payload.notas,
        creado_por=getattr(usuario, "username", "") or "",
    )
    db.add(cot)
    db.flush()
    for lo in lineas_orm:
        lo.cotizacion_id = cot.id
        db.add(lo)
    db.commit()
    db.refresh(cot)
    return _ser_cotizacion(cot, con_lineas=True)


@router.get("/cotizaciones/{cot_id}", summary="Obtener cotización guardada con líneas")
def obtener_cotizacion(cot_id: int, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    cot = db.query(Cotizacion).filter(Cotizacion.id == cot_id, Cotizacion.tenant_id == tenant_de(usuario)).first()
    if not cot:
        raise HTTPException(status_code=404, detail="Cotización no encontrada.")
    return _ser_cotizacion(cot, con_lineas=True)


@router.delete("/cotizaciones/{cot_id}", summary="Eliminar cotización guardada")
def eliminar_cotizacion(cot_id: int, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    cot = db.query(Cotizacion).filter(Cotizacion.id == cot_id, Cotizacion.tenant_id == tenant_de(usuario)).first()
    if not cot:
        raise HTTPException(status_code=404, detail="Cotización no encontrada.")
    db.delete(cot)
    db.commit()
    return {"ok": True}


@router.get("/cotizaciones/{cot_id}/xlsx", summary="Exportar cotización a Excel XLSX con fórmulas")
def exportar_cotizacion_xlsx(cot_id: int, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    tid = tenant_de(usuario)
    cot = db.query(Cotizacion).filter(Cotizacion.id == cot_id, Cotizacion.tenant_id == tid).first()
    if not cot:
        raise HTTPException(status_code=404, detail="Cotización no encontrada.")
    empresa = dom.asegurar_empresa_perfil(db, tid)
    contenido = generar_xlsx_cotizacion(cot, list(cot.lineas), empresa)
    nombre = f"{cot.codigo}_v{cot.version}.xlsx".replace(" ", "_")
    return Response(
        content=contenido,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{nombre}"'},
    )
