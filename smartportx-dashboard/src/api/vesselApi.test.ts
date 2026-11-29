import { describe, expect, it } from 'vitest'
import { buildRegisterVesselPayload, normalizeVesselDetail } from './vesselApi'

describe('vesselApi helpers', () => {
  it('builds register payload with backend field names', () => {
    expect(
      buildRegisterVesselPayload({
        imoNumber: ' IMO1234567 ',
        vesselName: ' Evergreen ',
        vesselType: 'CONTAINER',
        lengthM: 300,
        beamM: 45,
        draftM: 14,
        teuCapacity: 12000,
        flag: ' SG ',
      }),
    ).toEqual({
      imoNumber: 'IMO1234567',
      vesselName: 'Evergreen',
      vesselType: 'CONTAINER',
      lengthM: 300,
      beamM: 45,
      draftM: 14,
      teuCapacity: 12000,
      flag: 'SG',
    })
  })

  it('normalizes vessel detail envelopes', () => {
    const detail = normalizeVesselDetail(
      {
        id: 'v1',
        imoNumber: 'IMO1234567',
        vesselName: 'Evergreen',
        vesselType: 'CONTAINER',
        lengthM: 300,
        beamM: 45,
        draftM: 14,
        teuCapacity: 12000,
        grossTonnage: null,
        callSign: null,
        flag: null,
        operator: null,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        currentStatus: 'SCHEDULED',
      },
      { items: [] },
      { items: [] },
    )
    expect(detail.schedules).toEqual([])
    expect(detail.dischargePlans).toEqual([])
    expect(detail.vessel.currentStatus).toBe('SCHEDULED')
  })
})
