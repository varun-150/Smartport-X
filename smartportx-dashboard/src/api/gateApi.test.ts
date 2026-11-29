import { describe, expect, it } from 'vitest'
import { buildAppointmentListParams } from './gateApi'

describe('buildAppointmentListParams', () => {
  it('maps gate filters to backend query params and cursor pagination', () => {
    expect(
      buildAppointmentListParams({
        status: 'CONFIRMED',
        type: 'PICKUP',
        company: 'ACME',
        date: '2026-11-29',
        cursor: 'abc',
        limit: 20,
      }),
    ).toEqual({
      'filter[status]': 'CONFIRMED',
      'filter[type]': 'PICKUP',
      'filter[company]': 'ACME',
      'filter[date]': '2026-11-29',
      cursor: 'abc',
      limit: 20,
    })
  })

  it('omits empty filters', () => {
    expect(buildAppointmentListParams({})).toEqual({})
  })
})
