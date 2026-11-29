// Auth API client — paths verified against auth-service controllers.

import { del, get, patch, post, put, request } from '../lib/http'
import type {
  ChangePasswordRequest,
  CreateUserRequest,
  LoginRequest,
  LoginResponse,
  RefreshResponse,
  UpdateUserRequest,
  UserResponse,
  UsersPage,
  UsersQuery,
} from '../types'

export const authApi = {
  login: (req: LoginRequest) => post<LoginResponse>('/v1/auth/login', req),

  refresh: (refreshToken: string) =>
    post<RefreshResponse>('/v1/auth/refresh', { refreshToken }),

  logout: (accessToken: string) => request<void>({
    method: 'POST',
    url: '/v1/auth/logout',
    headers: { Authorization: `Bearer ${accessToken}` },
  }),

  changePassword: (req: ChangePasswordRequest) =>
    put<void>('/v1/auth/password', req),
}

export const usersApi = {
  list: (query: UsersQuery = {}) =>
    get<UsersPage>('/v1/users', {
      ...(query.role ? { 'filter[role]': query.role } : {}),
      ...(query.status ? { 'filter[status]': query.status } : {}),
      ...(query.search ? { 'filter[search]': query.search } : {}),
      ...(query.limit != null ? { limit: query.limit } : {}),
      ...(query.cursor ? { cursor: query.cursor } : {}),
      ...(query.sort ? { sort: query.sort } : {}),
    }),

  get: (id: string) => get<UserResponse>(`/v1/users/${id}`),

  create: (req: CreateUserRequest) => post<UserResponse>('/v1/users', req),

  update: (id: string, req: UpdateUserRequest) => put<UserResponse>(`/v1/users/${id}`, req),

  disable: (id: string) => patch<UserResponse>(`/v1/users/${id}/disable`),

  remove: (id: string) => del<void>(`/v1/users/${id}`),
}
