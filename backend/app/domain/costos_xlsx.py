"""Generador XLSX real de cotizaciones usando xlsxwriter (logo + fórmulas)."""
from __future__ import annotations

import base64
import io
from typing import Any

from app.models.costos import Cotizacion, CotizacionLinea, EmpresaPerfil


def _bytes_logo(logo_url: str) -> tuple[bytes, str] | None:
    raw = (logo_url or "").strip()
    if not raw.startswith("data:image/"):
        return None
    try:
        header, b64 = raw.split(",", 1)
        ext = "png"
        if "jpeg" in header or "jpg" in header:
            ext = "jpg"
        return base64.b64decode(b64), ext
    except Exception:
        return None


def generar_xlsx_cotizacion(
    cotizacion: Cotizacion,
    lineas: list[CotizacionLinea],
    empresa: EmpresaPerfil | None,
) -> bytes:
    import xlsxwriter

    salida = io.BytesIO()
    libro = xlsxwriter.Workbook(salida, {"in_memory": True})
    hoja = libro.add_worksheet("Cotizacion")

    color_corp = (empresa.color_corporativo if empresa and empresa.color_corporativo else "#09192d")
    fmt_titulo = libro.add_format({
        "bold": True, "font_size": 15, "font_color": "#ffffff",
        "bg_color": color_corp, "valign": "vcenter", "indent": 1,
    })
    fmt_sub = libro.add_format({"font_size": 9, "font_color": "#475569"})
    fmt_meta_k = libro.add_format({"bold": True, "font_size": 9, "bg_color": "#f1f5f9", "border": 1})
    fmt_meta_v = libro.add_format({"font_size": 9, "border": 1})
    fmt_th = libro.add_format({
        "bold": True, "font_size": 9, "font_color": "#ffffff",
        "bg_color": "#09192d", "border": 1, "align": "center", "valign": "vcenter",
    })
    fmt_txt = libro.add_format({"font_size": 9, "border": 1})
    fmt_num = libro.add_format({"font_size": 9, "border": 1, "num_format": "#,##0.00"})
    fmt_pct = libro.add_format({"font_size": 9, "border": 1, "num_format": "0.0%"})
    fmt_money = libro.add_format({"font_size": 9, "border": 1, "num_format": "#,##0.00"})
    fmt_total_lbl = libro.add_format({"bold": True, "font_size": 10, "bg_color": "#e2e8f0", "border": 1, "align": "right"})
    fmt_total_val = libro.add_format({"bold": True, "font_size": 10, "bg_color": "#e2e8f0", "border": 1, "num_format": "#,##0.00"})

    anchos = [14, 16, 36, 10, 12, 10, 12, 14, 16]
    for idx, ancho in enumerate(anchos):
        hoja.set_column(idx, idx, ancho)

    razon = empresa.razon_social if empresa else "MapOLT / FiberMap"
    logo_data = _bytes_logo(empresa.logo_url if empresa else "")
    hoja.set_row(0, 30)
    hoja.merge_range(0, 0, 0, 8, f"{razon}  —  COTIZACIÓN {cotizacion.codigo} v{cotizacion.version}", fmt_titulo)
    if logo_data:
        buf_img, ext = logo_data
        hoja.insert_image(0, 8, f"logo.{ext}", {"image_data": io.BytesIO(buf_img), "x_scale": 0.4, "y_scale": 0.4})

    if empresa:
        info = " | ".join(
            p for p in [empresa.documento_fiscal, empresa.telefono, empresa.correo, empresa.web] if p
        )
        hoja.merge_range(1, 0, 1, 8, info or empresa.direccion or "", fmt_sub)

    meta: list[tuple[str, Any]] = [
        ("Título", cotizacion.titulo),
        ("Moneda", cotizacion.moneda_visualizacion),
        ("Alcance", cotizacion.alcance_filtro),
        ("Área (m²)", round(float(cotizacion.area_m2 or 0.0), 2)),
        ("Perímetro (m)", round(float(cotizacion.perimetro_m or 0.0), 2)),
        ("Merma global (%)", float(cotizacion.merma_global_pct or 0.0)),
    ]
    fila = 3
    for i in range(0, len(meta), 2):
        k1, v1 = meta[i]
        hoja.write(fila, 0, k1, fmt_meta_k)
        hoja.merge_range(fila, 1, fila, 3, v1, fmt_meta_v)
        if i + 1 < len(meta):
            k2, v2 = meta[i + 1]
            hoja.write(fila, 4, k2, fmt_meta_k)
            hoja.merge_range(fila, 5, fila, 8, v2, fmt_meta_v)
        fila += 1

    fila += 1
    headers = [
        "Categoría", "SKU", "Insumo / Concepto", "Unidad",
        "Cant. Base", "Merma", "Cant. Final", "P. Unit.", "Subtotal",
    ]
    hoja.set_row(fila, 22)
    for col, text in enumerate(headers):
        hoja.write(fila, col, text, fmt_th)

    inicio_datos = fila + 1
    r = inicio_datos
    for linea in lineas:
        excel_r = r + 1
        hoja.write(r, 0, linea.categoria_snapshot, fmt_txt)
        hoja.write(r, 1, linea.sku_snapshot, fmt_txt)
        hoja.write(r, 2, linea.nombre_snapshot, fmt_txt)
        hoja.write(r, 3, linea.unidad_snapshot, fmt_txt)
        hoja.write_number(r, 4, float(linea.cantidad_base or 0.0), fmt_num)
        hoja.write_number(r, 5, float(linea.merma_pct or 0.0) / 100.0, fmt_pct)
        hoja.write_formula(r, 6, f"=ROUND(E{excel_r}*(1+F{excel_r}),2)", fmt_num, float(linea.cantidad_final or 0.0))
        hoja.write_number(r, 7, float(linea.precio_unitario_snapshot or 0.0), fmt_money)
        hoja.write_formula(r, 8, f"=ROUND(G{excel_r}*H{excel_r},2)", fmt_money, float(linea.subtotal_visualizacion or 0.0))
        r += 1

    if r == inicio_datos:
        hoja.merge_range(r, 0, r, 8, "Sin líneas en esta cotización.", fmt_txt)
        r += 1
        subtotal_formula = "0"
    else:
        subtotal_formula = f"=SUM(I{inicio_datos + 1}:I{r})"

    hoja.merge_range(r, 0, r, 7, f"Subtotal ({cotizacion.moneda_visualizacion})", fmt_total_lbl)
    hoja.write_formula(r, 8, subtotal_formula, fmt_total_val, float(cotizacion.subtotal or 0.0))
    sub_row = r + 1
    r += 1

    imp_pct = float(cotizacion.impuesto_pct or 0.0)
    hoja.merge_range(r, 0, r, 7, f"Impuesto ({imp_pct:.1f}%)", fmt_total_lbl)
    hoja.write_formula(
        r, 8, f"=ROUND(I{sub_row}*{imp_pct / 100.0},2)", fmt_total_val,
        round(float(cotizacion.subtotal or 0.0) * (imp_pct / 100.0), 2),
    )
    imp_row = r + 1
    r += 1

    hoja.merge_range(r, 0, r, 7, f"TOTAL ({cotizacion.moneda_visualizacion})", fmt_total_lbl)
    hoja.write_formula(r, 8, f"=I{sub_row}+I{imp_row}", fmt_total_val, float(cotizacion.total or 0.0))

    if cotizacion.notas or (empresa and empresa.pie_legal):
        r += 2
        nota = "\n".join(p for p in [cotizacion.notas, empresa.pie_legal if empresa else ""] if p)
        hoja.merge_range(r, 0, r, 8, nota, fmt_sub)

    libro.close()
    return salida.getvalue()
