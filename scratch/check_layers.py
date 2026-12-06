with open('frontend/js/mapa/ftth-mapa.js', 'r', encoding='utf-8') as f:
    text = f.read()

import re

for layer_id in ['ftth-postes-layer', 'ftth-puntos-layer', 'ftth-labels-layer']:
    m = re.search(r"map\.addLayer\(\{\s*id:\s*['\"]" + layer_id + r"['\"].*?\}\);", text, re.DOTALL)
    if m:
        print(f"=== {layer_id} ===")
        print(m.group(0))
        print("\n")
