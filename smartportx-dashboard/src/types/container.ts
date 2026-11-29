// Container contracts (container-service).

export type ContainerStatus =
  | 'REGISTERED'
  | 'AT_GATE'
  | 'IN_YARD'
  | 'LOADED'
  | 'DISCHARGED'
  | 'AT_GATE_OUT'
  | 'DEPARTED'
  | 'HELD'

export type ContainerType = '20DC' | '40DC' | '40HC' | '45HC' | '20RF' | '40RF' | '20TK' | '40TK'

export type MovementType =
  | 'GATE_IN'
  | 'GATE_OUT'
  | 'YARD_MOVE'
  | 'VESSEL_LOAD'
  | 'VESSEL_DISCHARGE'

export interface ContainerResponse {
  id: string
  containerNumber: string
  containerType: ContainerType | string
  status: ContainerStatus
  owner: string | null
  consignee: string | null
  shipper: string | null
  weight: number | null
  tareWeight: number | null
  maxPayload: number | null
  sealNumber: string | null
  billOfLading: string | null
  originPort: string | null
  destinationPort: string | null
  expectedArrival: string | null
  currentLocation: string | null
  dangerousGoods: boolean
  unNumber: string | null
  properShippingName: string | null
  hazardClass: string | null
  packingGroup: string | null
  flashPoint: string | null
  emergencyContact: string | null
  createdAt: string
  updatedAt: string
}

export interface ContainerMovement {
  movementId: string
  containerId: string
  containerNumber: string
  movementType: MovementType | string
  from: string | null
  to: string | null
  timestamp: string | null
  operator: string | null
  reason: string | null
  createdAt: string
}

export interface ContainerPagination {
  nextCursor: string | null
  hasMore: boolean
  totalCount: number
  limit: number
}

export interface ContainersPage {
  pagination: ContainerPagination
  data: ContainerResponse[]
}

export interface MovementsPage {
  pagination: ContainerPagination
  data: ContainerMovement[]
}

export interface ContainersQuery {
  status?: ContainerStatus
  type?: ContainerType
  owner?: string
  hasDangerousGoods?: boolean
  location?: string
  createdAfter?: string
  createdBefore?: string
  cursor?: string
  limit?: number
}