import { describe, expect, it } from 'vitest'
import { buildAdjustQuotaPayload } from './quotaApi'

describe('buildAdjustQuotaPayload', () => {
  it('sends only the cap and trimmed reason', () => {
    expect(buildAdjustQuotaPayload({ newMaxAppointments: 40, reason: '  Peak demand  ' })).toEqual({
      newMaxAppointments: 40,
      reason: 'Peak demand',
    })
  })

  it('omits blank reasons and never sends client attribution', () => {
    expect(buildAdjustQuotaPayload({ newMaxAppointments: 0, reason: '   ' })).toEqual({
      newMaxAppointments: 0,
    })
  })
})
