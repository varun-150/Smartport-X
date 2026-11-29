// Gate quota API client — paths verified against QuotaController.

import { get, post } from '../lib/http'
import type { AdjustQuotaRequest, AdjustQuotaResponse, QuotaListResponse } from '../types'

/** Keep client attribution out of the request; gate-service derives it from the JWT. */
export function buildAdjustQuotaPayload(input: {
  newMaxAppointments: number
  reason?: string
}): AdjustQuotaRequest {
  return {
    newMaxAppointments: input.newMaxAppointments,
    ...(input.reason?.trim() ? { reason: input.reason.trim() } : {}),
  }
}

export const quotaApi = {
  /** Always pass an explicit date: the backend's default date is stale. */
  list: (date: string) => get<QuotaListResponse>('/v1/quotas', { date }),

  adjust: (quotaId: string, req: AdjustQuotaRequest) =>
    post<AdjustQuotaResponse>(`/v1/quotas/${encodeURIComponent(quotaId)}/adjust`, req),
}
