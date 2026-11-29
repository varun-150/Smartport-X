// Yard API client — paths verified against yard-service controllers.
// The yard service returns `{ data: [...] }` envelopes whose field names differ from the
// dashboard view models. Normalisation is performed here so feature components consume
// the documented frontend types without crashing on undefined fields.

import { get, put } from '../lib/http'
import type {
  Block,
  BlockType,
  LayoutResponse,
  ListResponse,
  YardEquipment,
  YardMetrics,
  YardMetricsBlock,
} from '../types'

type DataEnvelope<T> = { data: T[] }

type RawBlockMetrics = {
  blockId: string
  blockCode: string
  blockType: string | null
  totalSlots: number
  occupiedSlots: number
  utilizationRate: number
  averageDwellDays?: number | null
  reshufflingRate?: number | null
  dangerousGoodsSlots?: number | null
  refrigeratedSlots?: number | null
  emptySlots?: number | null
}

type RawEquipment = {
  equipmentId: string
  code: string
  equipmentType: YardEquipment['type']
  assignedBlockId: string | null
  status: YardEquipment['status']
  movesTotal: number
  updatedAt?: string
}

type RawYardMetrics = {
  yardId: string
  period: string
  generatedAt: string
  totalSlots: number
  occupiedSlots: number
  availableSlots: number
  utilizationRate: number
  utilizationTrend?: Array<{ timestamp: string; rate: number }>
  averageDwellTimeDays?: number | null
  dwellTimeDistribution?: Array<{ range: string; count: number; percentage: number }> | null
  reshufflingRate?: number | null
  totalMoves24h?: number | null
  averageMovesPerHour?: number | null
  containersReceived24h?: number | null
  containersDispatched24h?: number | null
  dangerousGoodsCount: number
  refrigeratedCount: number
  emptyContainerCount?: number | null
}

export const yardApi = {
  layout: (params: { includeEmpty?: boolean; blockFilter?: string } = {}) =>
    get<LayoutResponse>('/v1/yard/layout', {
      ...(params.includeEmpty != null ? { includeEmpty: params.includeEmpty } : {}),
      ...(params.blockFilter ? { blockFilter: params.blockFilter } : {}),
    }),

  blocks: async () => {
    const response = await get<DataEnvelope<{ blockId: string; blockCode: string; type: BlockType | null; totalSlots: number; occupiedSlots: number; utilizationRate: number }>>('/v1/yard/blocks')
    const items = response?.data ?? []
    return {
      items,
      nextCursor: null,
      totalCount: items.length,
    } satisfies ListResponse<{ blockId: string; blockCode: string; type: BlockType | null; totalSlots: number; occupiedSlots: number; utilizationRate: number }>
  },

  block: (id: string) => get<Block>(`/v1/yard/blocks/${id}`),

  metrics: async (period: '24h' | '7d' | '30d' = '24h'): Promise<YardMetrics> => {
    const raw = await get<RawYardMetrics>('/v1/yard/metrics', { period })
    return {
      yardId: raw.yardId,
      period: raw.period,
      measuredAt: raw.generatedAt,
      totalSlots: raw.totalSlots,
      occupiedSlots: raw.occupiedSlots,
      slotsAvailable: raw.availableSlots,
      utilizationRate: raw.utilizationRate,
      averageMovesPerHour: raw.averageMovesPerHour ?? null,
      totalMoves24h: raw.totalMoves24h ?? null,
      refrigeratedCount: raw.refrigeratedCount,
      dangerousGoodsCount: raw.dangerousGoodsCount,
      reshufflingRate: raw.reshufflingRate ?? null,
      containersReceived24h: raw.containersReceived24h ?? null,
      containersDispatched24h: raw.containersDispatched24h ?? null,
      emptyContainerCount: raw.emptyContainerCount ?? null,
    }
  },

  metricsByBlock: async (): Promise<YardMetricsBlock[]> => {
    const response = await get<DataEnvelope<RawBlockMetrics>>('/v1/yard/metrics/blocks')
    return (response?.data ?? []).map((block) => ({
      blockCode: block.blockCode,
      type: block.blockType as BlockType | null,
      capacity: block.totalSlots,
      occupied: block.occupiedSlots,
      utilizationRate: block.utilizationRate,
      reshufflingRate: block.reshufflingRate ?? null,
      averageDwellDays: block.averageDwellDays ?? null,
      dangerousGoodsSlots: block.dangerousGoodsSlots ?? null,
      refrigeratedSlots: block.refrigeratedSlots ?? null,
      emptySlots: block.emptySlots ?? null,
    }))
  },

  equipment: async (): Promise<ListResponse<YardEquipment>> => {
    const response = await get<DataEnvelope<RawEquipment>>('/v1/yard/equipment')
    const items: YardEquipment[] = (response?.data ?? []).map((unit) => ({
      id: unit.equipmentId,
      equipmentCode: unit.code,
      type: unit.equipmentType,
      status: unit.status,
      currentBlockId: unit.assignedBlockId,
      currentBlockCode: null,
      operatorId: null,
      utilizationRate: 0,
      lastAssignedAt: unit.updatedAt ?? null,
    }))
    return { items, nextCursor: null, totalCount: items.length }
  },

  equipmentItem: (id: string) => get<YardEquipment>(`/v1/yard/equipment/${id}`),

  updateEquipment: (id: string, req: Partial<YardEquipment>) =>
    put<YardEquipment>(`/v1/yard/equipment/${id}`, req),
}
