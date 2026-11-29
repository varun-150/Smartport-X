// Gate / appointment API client — paths verified against gate-service controllers.

import { get, post, put } from '../lib/http'
import type {
  AppointmentListResponse,
  AppointmentQuery,
  AppointmentResponse,
  BookAppointmentRequest,
  CancelAppointmentRequest,
  ConfirmAppointmentRequest,
  PreviewAppointmentRequest,
  PreviewAppointmentResponse,
  UpdateAppointmentRequest,
} from '../types'

export function buildAppointmentListParams(query: AppointmentQuery = {}): Record<string, unknown> {
  return {
    ...(query.status ? { 'filter[status]': query.status } : {}),
    ...(query.type ? { 'filter[type]': query.type } : {}),
    ...(query.company ? { 'filter[company]': query.company } : {}),
    ...(query.date ? { 'filter[date]': query.date } : {}),
    ...(query.sort ? { sort: query.sort } : {}),
    ...(query.limit != null ? { limit: query.limit } : {}),
    ...(query.cursor ? { cursor: query.cursor } : {}),
  }
}

export const gateApi = {
  list: (query: AppointmentQuery = {}) =>
    get<AppointmentListResponse>('/v1/appointments', buildAppointmentListParams(query)),

  get: (id: string) => get<AppointmentResponse>(`/v1/appointments/${id}`),

  book: (req: BookAppointmentRequest) => post<AppointmentResponse>('/v1/appointments', req),

  update: (id: string, req: UpdateAppointmentRequest) =>
    put<AppointmentResponse>(`/v1/appointments/${id}`, req),

  preview: (req: PreviewAppointmentRequest) =>
    post<PreviewAppointmentResponse>('/v1/appointments/preview', req),

  confirm: (id: string, req: ConfirmAppointmentRequest = {}) =>
    post<AppointmentResponse>(`/v1/appointments/${id}/confirm`, req),

  cancel: (id: string, req: CancelAppointmentRequest = {}) =>
    post<AppointmentResponse>(`/v1/appointments/${id}/cancel`, req),
}