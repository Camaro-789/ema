import sqlite3, json

conn = sqlite3.connect('backend/tachira_maps.db')
c = conn.cursor()

c.execute("SELECT id, categoria, lat, lon, propiedades_instancia FROM ftth_elementos WHERE id = 140")
poste = c.fetchone()
print('Poste element 140 (numero 158):', poste)

plat, plon = poste[2], poste[3]
print(f'Poste 140 coordinates: lat={plat}, lon={plon}')

c.execute("SELECT id, categoria, propiedades_instancia, coords_json FROM ftth_elementos WHERE categoria = 'cables'")
for cb in c.fetchall():
    cid, ccat, cinst, ccoords = cb
    inst = json.loads(cinst) if cinst else {}
    coords = json.loads(ccoords) if ccoords else []
    postes_inter = inst.get('postes_intermedios', [])
    trazado = inst.get('trazado_ruta', [])
    
    # Check if 140 is in postes_intermedios or trazado
    is_in_inter = 140 in postes_inter
    is_in_trazado = any(isinstance(s, dict) and s.get('poste') == 140 for s in trazado)
    
    print(f'\nCable {cid} ({inst.get("nombre") or inst.get("name")}):')
    print('  postes_intermedios:', postes_inter)
    print('  in postes_intermedios?', is_in_inter)
    print('  in trazado_ruta?', is_in_trazado)
    print('  trazado_ruta:', trazado)
    
    # Check distance of each vertex to poste 140
    for idx, pt in enumerate(coords):
        d_lon = pt[0] - plon
        d_lat = pt[1] - plat
        dist_m = ((d_lon * 111320 * 0.99)**2 + (d_lat * 110574)**2)**0.5
        if dist_m < 50:  # within 50 meters
            print(f'    vertex {idx}: lon={pt[0]}, lat={pt[1]} -> distance to Poste 140: {dist_m:.3f} meters (d_lon={d_lon:.8f}, d_lat={d_lat:.8f})')
