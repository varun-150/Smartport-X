// Vessel contracts (vessel-service).

import type { ListResponse } from './api'

// Values match vessel-service VesselType exactly (backend rejects display labels).
export type VesselType = 'CONTAINER' | 'BULK' | 'TANKER' | 'GENERAL' | 'ROLL_ON_ROLL_OFF'

export type VesselStatus =
  | 'SCHEDULED'
  | 'APPROACHING'
  | 'ARRIVED'
  | 'AT_BERTH'
  | 'DEPARTED'

export type SchedulePriority = 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL'

export type ScheduleStatus = 'SCHEDULED' | 'ARRIVED' | 'AT_BERTH' | 'DEPARTED' | 'CANCELLED'

export type DischargePlanStatus = 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED'

export type DischargeContainerStatus = 'PENDING' | 'DISCHARGED' | 'IN_TRANSIT' | 'STACKED' | 'MISROUTED'

export interface RegisterVesselRequest {
  imoNumber: string
  vesselName: string
  vesselType: VesselType
  lengthM: number
  beamM: number
  draftM: number
  teuCapacity?: number
  grossTonnage?: number
  flag?: string
  operator?: string
  callSign?: string
}

export interface VesselResponse {
  id: string
  imoNumber: string
  vesselName: string
  vesselType: VesselType
  lengthM: number
  beamM: number
  draftM: number
  teuCapacity: number | null
  grossTonnage: number | null
  callSign: string | null
  flag: string | null
  operator: string | null
  createdAt: string
  updatedAt: string
}

export interface VesselDetailResponse extends VesselResponse {
  currentStatus: VesselStatus | null
}

export interface VesselSchedule {
  id: string
  vesselId: string
  voyageNumber: string
  berthNumber: string
  priority: SchedulePriority
  status: ScheduleStatus
  eta: string
  etd: string
  portOfCall: string | null
  nextPort: string | null
  estimatedTeUs: number | null
  actualTeUs: number | null
  arrivedAt: string | null
  departedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface DischargePlanProgress {
  totalContainers: number
  dischargedCount: number
  inTransitCount: number
  stackedCount: number
  pendingCount: number
  completionPercentage: number
  estimatedCompletion: string | null
}

export interface DischargePlanContainer {
  containerNumber: string
  containerType: string
  weightKg: number | null
  vesselPosition: string
  yardTarget: string | null
  status: DischargeContainerStatus
  actualYardPosition: string | null
  dischargedAt: string | null
  stackedAt: string | null
  operator: string | null
}

export interface DischargePlanResponse {
  id: string
  vesselId: string
  voyageNumber: string
  status: DischargePlanStatus
  totalContainers: number
  totalTeUs: number
  estimatedDurationMinutes: number
  createdAt: string
  progress: DischargePlanProgress
  containers: DischargePlanContainer[]
}

export interface VesselDetail {
  vessel: VesselDetailResponse
  schedules: VesselSchedule[]
  dischargePlans: DischargePlanResponse[]
}

export interface AddScheduleRequest {
  voyageNumber: string
  berthNumber: string
  eta: string
  etd: string
  priority?: SchedulePriority
  portOfCall?: string
  nextPort?: string
  estimatedTeUs?: number
}

export interface VesselQuery {
  status?: VesselStatus
  vesselType?: VesselType
  search?: string
}

export type VesselsPage = ListResponse<VesselResponse>