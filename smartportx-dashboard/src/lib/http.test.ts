import axios, { AxiosError, type AxiosAdapter } from 'axios'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from './http'
import { tokenStore } from './token'

function protectedAdapter(acceptedToken: string): AxiosAdapter {
  return async (config) => {
    const response = { data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config }
    if (config.headers.get('Authorization') !== `Bearer ${acceptedToken}`) {
      throw new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, undefined,
        { ...response, status: 401, statusText: 'Unauthorized' })
    }
    return response
  }
}

describe('HTTP refresh lifecycle', () => {
  beforeEach(() => tokenStore.save('expired-access', 'refresh-1'))

  it('retries with the new access token and uses the rotated credential on the next refresh', async () => {
    const refresh = vi.spyOn(axios, 'post')
      .mockResolvedValueOnce({ data: { accessToken: 'access-2', refreshToken: 'refresh-2' } })
      .mockResolvedValueOnce({ data: { accessToken: 'access-3', refreshToken: 'refresh-3' } })

    await expect(request({ url: '/v1/containers', adapter: protectedAdapter('access-2') }))
      .resolves.toEqual({ ok: true })
    expect(tokenStore.getRefreshToken()).toBe('refresh-2')
    await expect(request({ url: '/v1/containers', adapter: protectedAdapter('access-3') }))
      .resolves.toEqual({ ok: true })
    expect(refresh.mock.calls.map((call) => call[1])).toEqual([
      { refreshToken: 'refresh-1' }, { refreshToken: 'refresh-2' },
    ])
    expect(tokenStore.getRefreshToken()).toBe('refresh-3')
  })

  it('shares one refresh between concurrent unauthorized requests', async () => {
    const refresh = vi.spyOn(axios, 'post').mockResolvedValue({
      data: { accessToken: 'new-access', refreshToken: 'new-refresh' },
    })
    const config = { url: '/v1/containers', adapter: protectedAdapter('new-access') }
    await expect(Promise.all([request(config), request(config)])).resolves.toHaveLength(2)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('clears the session if rotation fails', async () => {
    vi.spyOn(axios, 'post').mockRejectedValue(new Error('Revoked refresh token'))
    await expect(request({ url: '/v1/containers', adapter: protectedAdapter('new-access') }))
      .rejects.toMatchObject({ status: 401 })
    expect(tokenStore.hasSession()).toBe(false)
  })

  it('does not restore tokens when a pending refresh finishes after logout', async () => {
    vi.spyOn(axios, 'post').mockImplementation(async () => {
      tokenStore.clear()
      return { data: { accessToken: 'new-access', refreshToken: 'new-refresh' } }
    })
    await expect(request({ url: '/v1/containers', adapter: protectedAdapter('new-access') }))
      .rejects.toMatchObject({ status: 401 })
    expect(tokenStore.hasSession()).toBe(false)
  })

  it('does not loop if the refreshed access token is also rejected', async () => {
    const refresh = vi.spyOn(axios, 'post').mockResolvedValue({
      data: { accessToken: 'still-invalid', refreshToken: 'new-refresh' },
    })
    await expect(request({ url: '/v1/containers', adapter: protectedAdapter('valid-access') }))
      .rejects.toMatchObject({ status: 401 })
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(tokenStore.hasSession()).toBe(false)
  })
})
