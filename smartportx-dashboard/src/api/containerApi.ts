// Container API client — paths verified against container-service controllers.

import { get, post } from '../lib/http'
import type {
  ContainerMovement,
  ContainerResponse,
  ContainersPage,
  ContainersQuery,
  MovementsPage,
} from '../types'

export interface ContainerListView {
  id: string
  containerNumber: string
  containerType: string
  owner: string
  weightKg: number | null
  status: ContainerResponse['status']
  location: string | null
  dangerousGoods: boolean
  updatedAt: string
}

export interface ContainersPageView {
  pagination: ContainersPage['pagination']
  data: ContainerListView[]
}

export interface ContainerMovementView {
  id: string
  containerId: string
  containerNumber: string
  type: string
  fromLocation: string | null
  toLocation: string | null
  performedBy: string | null
  performedAt: string | null
  notes: string | null
}

export interface MovementsPageView {
  pagination: MovementsPage['pagination']
  data: ContainerMovementView[]
}

export function buildContainerListParams(query: ContainersQuery = {}): Record<string, unknown> {
  return {
    ...(query.status ? { 'filter[status]': query.status } : {}),
    ...(query.type ? { 'filter[type]': query.type } : {}),
    ...(query.owner ? { 'filter[owner]': query.owner } : {}),
    ...(query.hasDangerousGoods != null ? { 'filter[hasDangerousGoods]': query.hasDangerousGoods } : {}),
    ...(query.location ? { 'filter[location]': query.location } : {}),
    ...(query.createdAfter ? { 'filter[createdAfter]': query.createdAfter } : {}),
    ...(query.createdBefore ? { 'filter[createdBefore]': query.createdBefore } : {}),
    ...(query.cursor ? { cursor: query.cursor } : {}),
    ...(query.limit != null ? { limit: query.limit } : {}),
  }
}

export function normalizeContainerListItem(container: ContainerResponse): ContainerListView {
  return {
    id: container.id,
    containerNumber: container.containerNumber,
    containerType: container.containerType,
    owner: container.owner ?? '—',
    weightKg: container.weight,
    status: container.status,
    location: container.currentLocation,
    dangerousGoods: container.dangerousGoods,
    updatedAt: container.updatedAt,
  }
}

export function normalizeContainersPage(page: ContainersPage): ContainersPageView {
  return {
    pagination: page.pagination,
    data: (page.data ?? []).map(normalizeContainerListItem),
  }
}

export function normalizeMovement(movement: ContainerMovement): ContainerMovementView {
  return {
    id: movement.movementId,
    containerId: movement.containerId,
    containerNumber: movement.containerNumber,
    type: movement.movementType,
    fromLocation: movement.from,
    toLocation: movement.to,
    performedBy: movement.operator,
    performedAt: movement.timestamp,
    notes: movement.reason,
  }
}

export function normalizeMovementsPage(page: MovementsPage): MovementsPageView {
  return {
    pagination: page.pagination,
    data: (page.data ?? []).map(normalizeMovement),
  }
}

export const containerApi = {
  list: async (query: ContainersQuery = {}) =>
    normalizeContainersPage(await get<ContainersPage>('/v1/containers', buildContainerListParams(query))),

  search: async (query: ContainersQuery) =>
    normalizeContainersPage(await post<ContainersPage>('/v1/containers/search', query)),

  get: (id: string) => get<ContainerResponse>(`/v1/containers/${id}`),

  movements: async (id: string) =>
    normalizeMovementsPage(await get<MovementsPage>(`/v1/containers/${id}/movements`)),
}