import { describe, expect, it } from 'vitest'
import {
  buildContainerListParams,
  normalizeContainerListItem,
  normalizeContainersPage,
  normalizeMovementsPage,
} from './containerApi'

describe('containerApi normalizers', () => {
  it('builds cursor pagination params with backend filter keys', () => {
    expect(
      buildContainerListParams({
        status: 'IN_YARD',
        type: '40HC',
        owner: 'MAERSK',
        hasDangerousGoods: true,
        cursor: 'next',
        limit: 25,
      }),
    ).toEqual({
      'filter[status]': 'IN_YARD',
      'filter[type]': '40HC',
      'filter[owner]': 'MAERSK',
      'filter[hasDangerousGoods]': true,
      cursor: 'next',
      limit: 25,
    })
  })

  it('normalizes container response fields to list view', () => {
    expect(
      normalizeContainerListItem({
        id: 'c1',
        containerNumber: 'MSCU1234567',
        containerType: '40HC',
        owner: 'MAERSK',
        consignee: null,
        shipper: null,
        status: 'IN_YARD',
        weight: 12000,
        tareWeight: null,
        maxPayload: null,
        sealNumber: null,
        billOfLading: null,
        originPort: 'SGSIN',
        destinationPort: 'USLAX',
        expectedArrival: null,
        currentLocation: 'A-01-01-1',
        dangerousGoods: true,
        unNumber: null,
        properShippingName: null,
        hazardClass: null,
        packingGroup: null,
        flashPoint: null,
        emergencyContact: null,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-02T00:00:00Z',
      }),
    ).toMatchObject({
      containerType: '40HC',
      weightKg: 12000,
      location: 'A-01-01-1',
      dangerousGoods: true,
    })
  })

  it('normalizes movements envelope and field names', () => {
    const page = normalizeMovementsPage({
      pagination: { nextCursor: null, hasMore: false, totalCount: 1, limit: 20 },
      data: [
        {
          movementId: 'm1',
          containerId: 'c1',
          containerNumber: 'MSCU1234567',
          movementType: 'YARD_PLACEMENT',
          from: 'GATE-IN-01',
          to: 'A-01-01-1',
          timestamp: '2026-01-01T00:00:00Z',
          operator: 'ops',
          reason: 'stored',
          createdAt: '2026-01-01T00:00:01Z',
        },
      ],
    })
    expect(page.pagination.totalCount).toBe(1)
    expect(page.data[0]).toEqual({
      id: 'm1',
      containerId: 'c1',
      containerNumber: 'MSCU1234567',
      type: 'YARD_PLACEMENT',
      fromLocation: 'GATE-IN-01',
      toLocation: 'A-01-01-1',
      performedBy: 'ops',
      performedAt: '2026-01-01T00:00:00Z',
      notes: 'stored',
    })
  })

  it('normalizes container pages', () => {
    const page = normalizeContainersPage({
      pagination: { nextCursor: 'n', hasMore: true, totalCount: 2, limit: 1 },
      data: [],
    })
    expect(page.pagination.hasMore).toBe(true)
    expect(page.data).toEqual([])
  })
})
