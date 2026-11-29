// Gate / appointment contracts (gate-service).

export type AppointmentType = 'PICKUP' | 'DELIVERY' | 'INSPECTION' | 'MAINTENANCE' | 'EMPTY_RETURN'

export type AppointmentStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'CHECKED_IN'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW'

export interface BookAppointmentRequest {
  truckingCompany: string
  truckLicensePlate: string
  driverName?: string
  driverLicense?: string
  appointmentType: AppointmentType
  containerNumber?: string
  preferredTimeSlot: string
  durationMinutes?: number
  gateLane?: string
  dangerousGoods?: boolean
  specialRequirements?: string[]
  notes?: string
}

export interface PreviewAppointmentRequest {
  appointmentType: AppointmentType
  preferredTimeSlot?: string
  containerNumber?: string
}

export interface PreviewAppointmentResponse {
  appointmentType: AppointmentType
  available: boolean
  suggestedSlot: string | null
  confirmationNumber: string | null
  availableSlots: number
  estimatedCost: number
}

export interface ConfirmAppointmentRequest {
  confirmationCode?: string
  verifiedBy?: string
}

export interface CancelAppointmentRequest {
  reason?: string
  cancelledBy?: string
}

export interface UpdateAppointmentRequest {
  preferredTimeSlot?: string
  truckLicensePlate?: string
  driverName?: string
  driverLicense?: string
  containerNumber?: string
  gateLane?: string
  specialRequirements?: string[]
  notes?: string
}

export interface AppointmentResponse {
  id: string | null
  appointmentId: string
  confirmationNumber: string | null
  truckingCompany: string
  truckLicensePlate: string
  driverName: string | null
  driverLicense: string | null
  appointmentType: AppointmentType
  containerNumber: string | null
  preferredTimeSlot: string
  durationMinutes: number
  status: AppointmentStatus
  gateLane: string | null
  yardLocation: string | null
  specialRequirements: string[]
  documents: string[]
  notes: string | null
  estimatedCost: number
  availableSlots: number
  createdAt: string
  updatedAt: string
}

export interface AppointmentPagination {
  nextCursor: string | null
  hasMore: boolean
  totalCount: number
  limit: number
}

export interface AppointmentListResponse {
  data: AppointmentResponse[]
  pagination: AppointmentPagination
}

export interface AppointmentQuery {
  status?: AppointmentStatus
  type?: AppointmentType
  company?: string
  date?: string
  sort?: 'asc' | 'desc'
  limit?: number
  cursor?: string
}

export interface QuotaResponse {
  quotaId: string
  appointmentDate: string
  timeSlotStart: string
  timeSlotEnd: string
  gateLane: string
  appointmentType: AppointmentType
  totalAppointments: number
  availableSlots: number
  reservedCount: number
  dynamic: boolean
  adjustedBy: string | null
  adjustmentReason: string | null
  updatedAt: string
}

export interface QuotaListResponse {
  data: QuotaResponse[]
}

/** Attribution is derived from the JWT by the service; clients must not send adjustedBy. */
export interface AdjustQuotaRequest {
  newMaxAppointments: number
  reason?: string
}

export interface AdjustQuotaResponse {
  quota: QuotaResponse
}