import { act, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Client, IFrame, StompConfig } from '@stomp/stompjs'
import { RealtimeProvider, useRealtime } from './realtime'
import { tokenStore } from './token'

const state = vi.hoisted(() => ({
  user: { role: 'READONLY' },
  options: {} as StompConfig,
  client: { connectHeaders: {} as Record<string, string>, subscribe: vi.fn(), activate: vi.fn(), deactivate: vi.fn() },
}))

vi.mock('./auth', () => ({ useAuth: () => ({ user: state.user }) }))
vi.mock('@stomp/stompjs', () => ({
  Client: class {
    constructor(options: StompConfig) {
      state.options = options
      return state.client
    }
  },
}))
vi.mock('sockjs-client', () => ({ default: class {} }))

function Status() {
  return <span>{useRealtime().status}</span>
}

describe('realtime authentication and subscriptions', () => {
  beforeEach(() => { state.user = { role: 'READONLY' } })

  it('uses the latest Bearer token for each CONNECT, including reconnects after rotation', async () => {
    render(<RealtimeProvider><Status /></RealtimeProvider>)
    tokenStore.save('access-1', 'refresh-1')
    await state.options.beforeConnect?.(state.client as unknown as Client)
    expect(state.client.connectHeaders).toEqual({ Authorization: 'Bearer access-1' })
    tokenStore.save('access-2', 'refresh-2')
    await state.options.beforeConnect?.(state.client as unknown as Client)
    expect(state.client.connectHeaders).toEqual({ Authorization: 'Bearer access-2' })
    tokenStore.clear()
    await state.options.beforeConnect?.(state.client as unknown as Client)
    expect(state.client.connectHeaders).toEqual({})
  })

  it.each([
    ['READONLY', ['/topic/dashboard/summary', '/topic/alerts']],
    ['GATE_OPERATOR', ['/topic/dashboard/summary', '/topic/gate-status', '/topic/alerts']],
    ['YARD_MANAGER', ['/topic/dashboard/summary', '/topic/alerts']],
    ['TERMINAL_OP', ['/topic/dashboard/summary', '/topic/yard-status', '/topic/vessel-status', '/topic/alerts']],
    ['ADMIN', ['/topic/dashboard/summary', '/topic/yard-status', '/topic/gate-status', '/topic/vessel-status', '/topic/alerts']],
  ])('subscribes %s only to real backend topics permitted for that role', (role, topics) => {
    state.user = { role }
    render(<RealtimeProvider><Status /></RealtimeProvider>)
    act(() => state.options.onConnect?.({} as IFrame))
    expect(screen.getByText('CONNECTED')).toBeInTheDocument()
    expect(state.client.subscribe.mock.calls.map((call) => call[0])).toEqual(topics)
  })
})
