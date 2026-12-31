import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { esAnclableAPoste } from './categorias.ts'
import { moverFeaturesAncladasAPoste, moverPendientesAnclados } from './anclajePoste.ts'
import type { MapFeature, PendienteGuardarItem } from './types.ts'

function featurePuntual(
  id: number | string,
  categoria: string,
  lon: number,
  lat: number,
  posteRefId?: number | null
): MapFeature {
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [lon, lat] },
    properties: {
      id,
      categoria,
      poste_ref_id: posteRefId ?? null,
      pendiente: typeof id === 'string',
    },
  }
}

describe('anclajePoste — cajas/mangas/reservas siguen al poste movido', () => {
  it('reconoce caja, manga y reserva como categorías anclables', () => {
    for (const cat of ['cajanap', 'CAJA', 'manga', 'reserva', 'Reservas']) {
      assert.equal(esAnclableAPoste(cat), true, cat)
    }
    for (const cat of ['poste', 'cables', 'armario', 'luminaria', '', null, undefined]) {
      assert.equal(esAnclableAPoste(cat), false, String(cat))
    }
  })

  it('mueve al poste las ancladas (guardadas y provisionales) y deja el resto igual', () => {
    const poste = featurePuntual(10, 'poste', -72.24, 7.78)
    const cajaGuardada = featurePuntual(20, 'cajanap', -72.24, 7.78, 10)
    const mangaPendiente = featurePuntual('tmp-manga', 'manga', -72.24, 7.78, 10)
    const reservaPendiente = featurePuntual('tmp-reserva', 'reserva', -72.24, 7.78, 10)
    const cajaDeOtroPoste = featurePuntual(21, 'cajanap', -72.25, 7.79, 11)
    const cable = {
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: [[-72.24, 7.78], [-72.25, 7.78]] },
      properties: { id: 30, categoria: 'cables', poste_ref_id: 10 },
    } satisfies MapFeature

    const movidos = moverFeaturesAncladasAPoste(
      [poste, cajaGuardada, mangaPendiente, reservaPendiente, cajaDeOtroPoste, cable],
      10,
      -72.23,
      7.77
    )

    assert.deepEqual(movidos[0].geometry?.coordinates, [-72.24, 7.78])
    for (const f of movidos.slice(1, 4)) {
      assert.deepEqual(f.geometry?.coordinates, [-72.23, 7.77])
      assert.equal(Number(f.properties?.lon), -72.23)
      assert.equal(Number(f.properties?.lat), 7.77)
    }
    assert.deepEqual(movidos[4].geometry?.coordinates, [-72.25, 7.79])
    assert.deepEqual(movidos[5].geometry?.coordinates, [[-72.24, 7.78], [-72.25, 7.78]])
  })

  it('actualiza el body de los pendientes anclados para que se guarden en la posición nueva', () => {
    const pendientes: PendienteGuardarItem[] = [
      {
        tempId: 'tmp-caja',
        body: { proyecto_id: 1, tipo_id: 1, categoria: 'cajanap', lat: 7.78, lon: -72.24, poste_ref_id: 10 },
        etiqueta: 'Caja',
        alGuardar: null,
        meta: null,
        color: null,
      },
      {
        tempId: 'tmp-reserva',
        body: { proyecto_id: 1, tipo_id: 2, categoria: 'reserva', lat: 7.78, lon: -72.24, poste_ref_id: 10 },
        etiqueta: 'Reserva',
        alGuardar: null,
        meta: null,
        color: null,
      },
      {
        tempId: 'tmp-otro-poste',
        body: { proyecto_id: 1, tipo_id: 1, categoria: 'manga', lat: 7.79, lon: -72.25, poste_ref_id: 11 },
        etiqueta: 'Manga',
        alGuardar: null,
        meta: null,
        color: null,
      },
      {
        tempId: 'tmp-cable',
        body: {
          proyecto_id: 1,
          tipo_id: 3,
          categoria: 'cables',
          lat: 7.78,
          lon: -72.24,
          poste_ref_id: 10,
          coords_json: [[-72.24, 7.78], [-72.25, 7.78]],
        },
        etiqueta: 'Cable',
        alGuardar: null,
        meta: null,
        color: null,
      },
    ]

    const movidos = moverPendientesAnclados(pendientes, 10, -72.23, 7.77)
    assert.equal(movidos, 2)
    assert.deepEqual([pendientes[0].body.lon, pendientes[0].body.lat], [-72.23, 7.77])
    assert.deepEqual([pendientes[1].body.lon, pendientes[1].body.lat], [-72.23, 7.77])
    assert.deepEqual([pendientes[2].body.lon, pendientes[2].body.lat], [-72.25, 7.79])
    assert.deepEqual([pendientes[3].body.lon, pendientes[3].body.lat], [-72.24, 7.78])
    assert.equal(moverPendientesAnclados(pendientes, 10, -72.23, 7.77), 0)
  })
})
