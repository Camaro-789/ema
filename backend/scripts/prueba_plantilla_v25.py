"""
prueba_plantilla_v25.py — La plantilla visual NO se toca (regla R1).

`frontend/pop_gestor_v25.html` es la referencia visual y de comportamiento del
módulo nativo. Se lee, nunca se edita. Esta prueba falla si cambia un solo byte.

Uso (desde backend/):
    python scripts/prueba_plantilla_v25.py

Salida: código 0 si el SHA256 coincide; 1 si cambió (y explica qué hacer).
"""
import hashlib
import os
import sys

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

SHA256_ESPERADO = "5063C6020FDE41C759BB6947C27A54B7C1138FC9F59D2BEC30B5FE341F338E0E"

# Historial de cambios intencionales de la plantilla (R1):
#   4B16000E…  versión congelada original.
#   FDE7E363…  los puntos de control del panel dinámico ya no deforman la línea:
#              el punto se inserta sobre el tramo (misma y/x) y los codos que ya
#              existían se congelan como anclas invisibles; el ruteo usa la
#              orientación de cada punto para no «caer» en vertical sobre la caja.
#   456F167C…  la línea se agarra y se da forma con el BOTÓN IZQUIERDO (clic +
#              arrastrar); el clic derecho ya no pone puntos y el trazo se limpia
#              de colineales y picos de ida y vuelta.
#   D939D9C1…  remate: los puntos de control fallidos devuelven -1 (nunca `false`,
#              que en JS es >= 0 y colaba como índice válido).
#   1027126D…  al pulsar ENCIMA de un codo se agarra ESE codo (antes se insertaba un
#              punto pegado al codo y el codo no se movía); los codos se ven en gris
#              al pasar el ratón y al moverlos pasan a ser puntos del usuario.
#   5063C602…  los puntos de control son INVISIBLES: solo se dibuja la línea. Agarrar
#              y arrastrar la línea da forma; los codos del trazo se materializan como
#              puntos internos para que cualquiera se pueda mover sin descuadrar la
#              forma. El clic derecho sobre la línea devuelve el trazo automático.

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLANTILLA = os.path.join(os.path.dirname(BASE), "frontend", "pop_gestor_v25.html")


def sha256(ruta: str) -> str:
    digest = hashlib.sha256()
    with open(ruta, "rb") as archivo:
        for bloque in iter(lambda: archivo.read(65536), b""):
            digest.update(bloque)
    return digest.hexdigest().upper()


def main() -> int:
    print("Plantilla visual v25 (R1)")
    print(f"  archivo : {PLANTILLA}")
    if not os.path.exists(PLANTILLA):
        print("  [FALLO] la plantilla no existe.")
        print("          Restaurala desde git:  git checkout -- frontend/pop_gestor_v25.html")
        return 1

    actual = sha256(PLANTILLA)
    print(f"  sha256  : {actual}")
    print(f"  esperado: {SHA256_ESPERADO}")
    if actual != SHA256_ESPERADO:
        print("  [FALLO] la plantilla CAMBIÓ. Es de solo lectura (R1).")
        print("          Reviértela:  git checkout -- frontend/pop_gestor_v25.html")
        print("          Si el cambio fuera intencional, actualiza SHA256_ESPERADO")
        print("          en este script y documéntalo (nunca al revés).")
        return 1

    bytes_totales = os.path.getsize(PLANTILLA)
    print(f"  [OK]    intacta ({bytes_totales} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
