// Vessel API client — paths verified against vessel-service controllers.

import { del, get, patch, post, put } from '../lib/http'
import type {
  AddScheduleRequest,
  DischargePlanResponse,
  RegisterVesselRequest,
  VesselDetail,
  VesselDetailResponse,
  VesselQuery,
  VesselResponse,
  VesselSchedule,
  VesselsPage,
} from '../types'

type ItemEnvelope<T> = { items: T[] }

export function buildRegisterVesselPayload(input: {
  vesselName: string
  imoNumber: string
  vesselType: RegisterVesselRequest['vesselType']
  lengthM: number
  beamM: number
  draftM: number
  teuCapacity?: number | null
  grossTonnage?: number | null
  flag?: string
  operator?: string
  callSign?: string
}): RegisterVesselRequest {
  return {
    imoNumber: input.imoNumber.trim(),
    vesselName: input.vesselName.trim(),
    vesselType: input.vesselType,
    lengthM: input.lengthM,
    beamM: input.beamM,
    draftM: input.draftM,
    ...(input.teuCapacity != null ? { teuCapacity: input.teuCapacity } : {}),
    ...(input.grossTonnage != null ? { grossTonnage: input.grossTonnage } : {}),
    ...(input.flag?.trim() ? { flag: input.flag.trim() } : {}),
    ...(input.operator?.trim() ? { operator: input.operator.trim() } : {}),
    ...(input.callSign?.trim() ? { callSign: input.callSign.trim() } : {}),
  }
}

export function normalizeVesselDetail(
  vessel: VesselDetailResponse,
  schedules: ItemEnvelope<VesselSchedule> | VesselSchedule[],
  plans: ItemEnvelope<DischargePlanResponse> | DischargePlanResponse[],
): VesselDetail {
  return {
    vessel,
    schedules: Array.isArray(schedules) ? schedules : schedules?.items ?? [],
    dischargePlans: Array.isArray(plans) ? plans : plans?.items ?? [],
  }
}

export const vesselApi = {
  list: (query: VesselQuery = {}) =>
    get<VesselsPage>('/v1/vessels', {
      ...(query.status ? { 'filter[status]': query.status } : {}),
      ...(query.vesselType ? { 'filter[vesselType]': query.vesselType } : {}),
      ...(query.search ? { 'filter[search]': query.search } : {}),
    }),

  register: (req: RegisterVesselRequest) => post<VesselResponse>('/v1/vessels', req),

  get: async (id: string): Promise<VesselDetail> => {
    const [vessel, schedules, plans] = await Promise.all([
      get<VesselDetailResponse>(`/v1/vessels/${id}`),
      get<ItemEnvelope<VesselSchedule>>(`/v1/vessels/${id}/schedules`),
      get<ItemEnvelope<DischargePlanResponse>>(`/v1/vessels/${id}/discharge-plans`),
    ])
    return normalizeVesselDetail(vessel, schedules, plans)
  },

  update: (id: string, req: RegisterVesselRequest) => put<VesselResponse>(`/v1/vessels/${id}`, req),

  remove: (id: string) => del<void>(`/v1/vessels/${id}`),

  addSchedule: (vesselId: string, req: AddScheduleRequest) =>
    post<VesselSchedule>(`/v1/vessels/${vesselId}/schedules`, req),

  schedules: (vesselId: string) =>
    get<ItemEnvelope<VesselSchedule>>(`/v1/vessels/${vesselId}/schedules`),

  updateScheduleStatus: (scheduleId: string, status: VesselSchedule['status']) =>
    patch<VesselSchedule>(`/v1/schedules/${scheduleId}/status`, { status }),
}
