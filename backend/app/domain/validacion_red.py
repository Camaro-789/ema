"""Reglas de validación de la red (puras, sin base de datos).

Reciben listas de dicts ya extraídas por el router y devuelven una lista de
hallazgos `{regla, severidad, entidad, entidad_id, mensaje}`. Al ser funciones
puras se prueban sin BD y el router queda delgado.
"""
from collections import Counter
from typing import Any, Dict, Iterable, List

ERROR = "error"
AVISO = "aviso"


def _hallazgo(regla: str, severidad: str, entidad: str, entidad_id: Any, mensaje: str) -> Dict[str, Any]:
    return {"regla": regla, "severidad": severidad, "entidad": entidad,
            "entidad_id": entidad_id, "mensaje": mensaje}


def validar_red(
    cables: Iterable[Dict[str, Any]],
    fibras: Iterable[Dict[str, Any]],
    dispositivos: Iterable[Dict[str, Any]],
    puertos: Iterable[Dict[str, Any]],
    hilos_drop: Iterable[int],
    divisiones_validas: Iterable[str],
) -> List[Dict[str, Any]]:
    """Revisa la red completa y devuelve los hallazgos (vacío = red sana)."""
    hallazgos: List[Dict[str, Any]] = []
    hilos_drop = set(hilos_drop)
    divisiones = set(divisiones_validas)

    # Cable drop con un total de hilos que no existe en el mercado
    for c in cables:
        if c.get("estructura") == "drop" and c.get("total_hilos") not in hilos_drop:
            hallazgos.append(_hallazgo(
                "drop_hilos_invalidos", ERROR, "cable", c["id"],
                f"El cable drop «{c.get('nombre')}» tiene {c.get('total_hilos')} hilos; "
                f"solo se admiten {', '.join(str(n) for n in sorted(hilos_drop))}."))

    # Hilo sin los dos extremos anclados a un nodo
    for f in fibras:
        faltan = {"A", "B"} - set(f.get("extremos") or ())
        if faltan:
            hallazgos.append(_hallazgo(
                "hilo_sin_extremo", AVISO, "fibra", f["id"],
                f"El hilo #{f.get('hilo_global_no')} del cable {f.get('elemento_id')} "
                f"no está anclado en el extremo {', '.join(sorted(faltan))}."))

    # Splitter con una división que no existe
    for d in dispositivos:
        if d.get("tipo") == "splitter" and d.get("division") and d["division"] not in divisiones:
            hallazgos.append(_hallazgo(
                "splitter_division_invalida", ERROR, "dispositivo", d["id"],
                f"El splitter «{d.get('serie') or d['id']}» tiene la división «{d['division']}», "
                "que no es válida."))

    # Puerto duplicado dentro de un mismo dispositivo
    cuenta = Counter((p["dispositivo_id"], p["direccion"], p["puerto_no"]) for p in puertos)
    for (disp, direccion, numero), veces in cuenta.items():
        if veces > 1:
            hallazgos.append(_hallazgo(
                "puerto_duplicado", ERROR, "dispositivo", disp,
                f"El puerto {direccion} {numero} del dispositivo {disp} aparece {veces} veces."))

    return hallazgos
