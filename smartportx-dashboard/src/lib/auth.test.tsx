import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { authApi } from '../api/authApi'
import { AuthProvider, useAuth } from './auth'
import { tokenStore } from './token'
import { MemoryRouter } from 'react-router-dom'
import { AppLayout } from '../app/layout'

vi.mock('./realtime', () => ({ useRealtime: () => ({ status: 'DISABLED' }) }))

function Session() {
  const { isAuthenticated, logout } = useAuth()
  return <button onClick={logout}>{isAuthenticated ? 'Sign out' : 'Signed out'}</button>
}

describe('logout', () => {
  it('connects the actual application sign-out button to server revocation', () => {
    tokenStore.save('access', 'refresh')
    tokenStore.saveUser({ id: 'user-1', username: 'demo-user', role: 'READONLY' })
    const logout = vi.spyOn(authApi, 'logout').mockResolvedValue(undefined)
    render(<MemoryRouter><AuthProvider><AppLayout /></AuthProvider></MemoryRouter>)
    expect(screen.getByText('demo-user')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(screen.queryByText('demo-user')).not.toBeInTheDocument()
    expect(tokenStore.hasSession()).toBe(false)
    expect(logout).toHaveBeenCalledWith('access')
  })

  it('clears the tab immediately and authenticates revocation with the captured access token', () => {
    tokenStore.save('access', 'refresh')
    tokenStore.saveUser({ id: 'user-1', role: 'READONLY' })
    const logout = vi.spyOn(authApi, 'logout').mockReturnValue(new Promise(() => {}))
    render(<AuthProvider><Session /></AuthProvider>)
    fireEvent.click(screen.getByText('Sign out'))
    expect(screen.getByText('Signed out')).toBeInTheDocument()
    expect(tokenStore.hasSession()).toBe(false)
    expect(tokenStore.getRefreshToken()).toBeNull()
    expect(logout).toHaveBeenCalledWith('access')
  })

  it('remains locally signed out if the revocation endpoint is unreachable', async () => {
    tokenStore.save('access', 'refresh')
    tokenStore.saveUser({ id: 'user-1', role: 'READONLY' })
    const logout = vi.spyOn(authApi, 'logout').mockRejectedValue(new Error('Network unavailable'))
    render(<AuthProvider><Session /></AuthProvider>)
    fireEvent.click(screen.getByText('Sign out'))
    await waitFor(() => expect(logout).toHaveBeenCalledOnce())
    expect(screen.getByText('Signed out')).toBeInTheDocument()
    expect(tokenStore.readUser()).toBeNull()
  })
})
