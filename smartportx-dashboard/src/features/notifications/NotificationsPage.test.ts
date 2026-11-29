import { describe, expect, it } from 'vitest'
import { normalizeNotificationPayload } from './NotificationsPage'

describe('normalizeNotificationPayload', () => {
  it('maps backend notification payload fields', () => {
    expect(
      normalizeNotificationPayload({
        notificationId: 'n1',
        userId: 'u1',
        title: 'Alert',
        message: 'Gate queue',
        category: 'ALERT',
        severity: 'WARNING',
        timestamp: '2026-11-29T10:00:00Z',
        actionUrl: '/gate',
        data: { appointmentId: 'a1' },
        read: false,
      }),
    ).toEqual({
      id: 'n1',
      userId: 'u1',
      title: 'Alert',
      message: 'Gate queue',
      category: 'ALERT',
      severity: 'WARNING',
      read: false,
      createdAt: '2026-11-29T10:00:00Z',
      actionUrl: '/gate',
      topic: null,
      data: { appointmentId: 'a1' },
    })
  })

  it('returns null for invalid payloads', () => {
    expect(normalizeNotificationPayload({})).toBeNull()
  })
})
