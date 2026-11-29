// Containers module — registrated container list with filters and pagination.

import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { containerApi, type ContainerListView, type ContainerMovementView } from '../../api/containerApi'
import { formatDateTime, formatWeight } from '../../lib/format'
import { useAsync } from '../../lib/hooks'
import type { ContainerResponse, ContainerStatus, ContainerType, ContainersQuery } from '../../types'
import { Button, Field, Input, Select, Table, type Column } from '../../ui/controls'
import { EmptyState, ErrorPanel, Kicker, Spinner } from '../../ui/primitives'
import { ContainerStatusCell } from '../status'

const PAGE_SIZE = 20

const STATUS_OPTIONS: Array<{ value: ContainerStatus; label: string }> = [
  { value: 'REGISTERED', label: 'Registered' },
  { value: 'AT_GATE', label: 'At gate' },
  { value: 'IN_YARD', label: 'In yard' },
  { value: 'LOADED', label: 'Loaded' },
  { value: 'DISCHARGED', label: 'Discharged' },
  { value: 'AT_GATE_OUT', label: 'At gate out' },
  { value: 'DEPARTED', label: 'Departed' },
  { value: 'HELD', label: 'Held' },
]

const TYPE_OPTIONS: Array<{ value: ContainerType; label: string }> = [
  { value: '20DC', label: '20DC' },
  { value: '40DC', label: '40DC' },
  { value: '40HC', label: '40HC' },
  { value: '45HC', label: '45HC' },
  { value: '20RF', label: '20RF' },
  { value: '40RF', label: '40RF' },
  { value: '20TK', label: '20TK' },
  { value: '40TK', label: '40TK' },
]

interface FilterDraft {
  status: ContainerStatus | ''
  type: ContainerType | ''
  owner: string
  dangerousGoods: boolean
}

const EMPTY_DRAFT: FilterDraft = { status: '', type: '', owner: '', dangerousGoods: false }

export function ContainerDetailPage() {
  const { containerId } = useParams<'containerId'>()
  const { data, error, loading, reload } = useAsync(
    () => {
      if (!containerId) return Promise.reject(new Error('Missing container id.'))
      return containerApi.get(containerId)
    },
    [containerId],
  )

  return (
    <div className="page">
      <div className="page-intro">
        <Kicker>Containers</Kicker>
        <h1>Container detail</h1>
        <Link className="btn btn-ghost btn-sm" to="/containers">Back to register</Link>
      </div>

      {loading ? (
        <Spinner label="Loading container" />
      ) : error ? (
        <ErrorPanel error={error} onRetry={reload} />
      ) : data ? (
        <>
          <ContainerDetailCard container={data} />
          <MovementHistory containerId={data.id} />
        </>
      ) : (
        <EmptyState title="Container not found." hint={`No record for id ${containerId}.`} />
      )}
    </div>
  )
}

function ContainerDetailCard({ container }: { container: ContainerResponse }) {
  return (
    <div className="panel">
      <div className="panel-header">
        <h2 className="panel-title">{container.containerNumber}</h2>
      </div>
      <dl className="meta">
        <dt>Type</dt>
        <dd><span className="mono">{container.containerType}</span></dd>
        <dt>Owner</dt>
        <dd>{container.owner ?? '—'}</dd>
        <dt>Status</dt>
        <dd><ContainerStatusCell status={container.status} /></dd>
        <dt>Weight</dt>
        <dd>{formatWeight(container.weight)}</dd>
        <dt>Location</dt>
        <dd>{container.currentLocation ?? '—'}</dd>
        <dt>Dangerous goods</dt>
        <dd>{container.dangerousGoods ? 'Yes' : 'No'}</dd>
        <dt>Origin / destination</dt>
        <dd>{container.originPort ?? '—'} / {container.destinationPort ?? '—'}</dd>
        <dt>Registered</dt>
        <dd>{formatDateTime(container.createdAt)}</dd>
        <dt>Updated</dt>
        <dd>{formatDateTime(container.updatedAt)}</dd>
      </dl>
    </div>
  )
}

const movementColumns: Column<ContainerMovementView>[] = [
  { key: 'time', header: 'Time', accessor: (row) => formatDateTime(row.performedAt) },
  { key: 'type', header: 'Type', accessor: (row) => <span className="mono">{row.type}</span> },
  {
    key: 'route',
    header: 'From → To',
    accessor: (row) => `${row.fromLocation ?? '—'} → ${row.toLocation ?? '—'}`,
  },
  { key: 'operator', header: 'Operator', accessor: (row) => row.performedBy ?? '—' },
  { key: 'notes', header: 'Reason', accessor: (row) => row.notes ?? '—' },
]

/** Review-3 feature: persisted container movement history, isolated from the detail fetch. */
export function MovementHistory({ containerId }: { containerId: string }) {
  const { data, error, loading, reload } = useAsync(
    () => containerApi.movements(containerId),
    [containerId],
  )

  return (
    <section className="panel" aria-labelledby="movement-history-title">
      <div className="panel-header">
        <h2 className="panel-title" id="movement-history-title">Movement history</h2>
        <span className="meta">Latest {data?.pagination.limit ?? 50} events</span>
      </div>
      {loading ? (
        <Spinner label="Loading movement history" />
      ) : error ? (
        <ErrorPanel error={error} onRetry={reload} />
      ) : (
        <Table
          columns={movementColumns}
          rows={data?.data ?? []}
          rowKey={(row) => row.id}
          emptyMessage="No movements recorded for this container."
        />
      )}
    </section>
  )
}

const columns: Column<ContainerListView>[] = [
  {
    key: 'containerNumber',
    header: 'Container',
    accessor: (row) => <Link to={`/containers/${row.id}`} className="mono">{row.containerNumber}</Link>,
  },
  { key: 'type', header: 'Type', accessor: (row) => <span className="mono">{row.containerType}</span> },
  { key: 'owner', header: 'Owner', accessor: (row) => row.owner },
  { key: 'weight', header: 'Weight', align: 'right', accessor: (row) => formatWeight(row.weightKg) },
  { key: 'flags', header: 'Flags', accessor: (row) => <span className="mono">{row.dangerousGoods ? 'DG' : '—'}</span> },
  { key: 'status', header: 'Status', accessor: (row) => <ContainerStatusCell status={row.status} /> },
  { key: 'updatedAt', header: 'Updated', accessor: (row) => formatDateTime(row.updatedAt) },
]

export function ContainersPage() {
  const [draft, setDraft] = useState<FilterDraft>(EMPTY_DRAFT)
  const [applied, setApplied] = useState<FilterDraft>(EMPTY_DRAFT)
  const [cursor, setCursor] = useState<string | null>(null)
  const [cursorHistory, setCursorHistory] = useState<Array<string | null>>([])

  const query: ContainersQuery = {
    ...(applied.status ? { status: applied.status } : {}),
    ...(applied.type ? { type: applied.type } : {}),
    ...(applied.owner.trim() ? { owner: applied.owner.trim() } : {}),
    ...(applied.dangerousGoods ? { hasDangerousGoods: true } : {}),
    ...(cursor ? { cursor } : {}),
    limit: PAGE_SIZE,
  }

  const { data, error, loading, reload } = useAsync(() => containerApi.list(query), [applied, cursor])

  function applyFilters() {
    setCursor(null)
    setCursorHistory([])
    setApplied(draft)
  }

  function resetFilters() {
    setDraft(EMPTY_DRAFT)
    setApplied(EMPTY_DRAFT)
    setCursor(null)
    setCursorHistory([])
  }

  return (
    <div className="page">
      <div className="page-intro">
        <Kicker>Containers</Kicker>
        <h1>Container Register</h1>
      </div>

      <form
        className="filterbar"
        onSubmit={(event) => {
          event.preventDefault()
          applyFilters()
        }}
      >
        <Field label="Status">
          <Select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as ContainerStatus | '' })}>
            <option value="">All</option>
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Type">
          <Select value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value as ContainerType | '' })}>
            <option value="">All</option>
            {TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Owner">
          <Input value={draft.owner} onChange={(e) => setDraft({ ...draft, owner: e.target.value })} placeholder="e.g. MAERSK" />
        </Field>
        <Field label="Dangerous goods">
          <input
            type="checkbox"
            checked={draft.dangerousGoods}
            onChange={(e) => setDraft({ ...draft, dangerousGoods: e.target.checked })}
          />
        </Field>
        <div className="spacer" />
        <Button variant="primary" type="submit">Apply</Button>
        <Button variant="ghost" type="button" onClick={resetFilters}>Reset</Button>
      </form>

      {loading ? (
        <Spinner label="Loading containers" />
      ) : error ? (
        <ErrorPanel error={error} onRetry={reload} />
      ) : data ? (
        <>
          <Table
            columns={columns}
            rows={data.data}
            rowKey={(row) => row.id}
            emptyMessage={applied === EMPTY_DRAFT ? 'No containers registered yet.' : 'No containers match these filters.'}
          />
          <div className="pagination">
            <span className="mono-gap">{data.pagination.totalCount} total</span>
            <Button
              size="sm"
              disabled={cursorHistory.length === 0}
              aria-label="Previous page"
              onClick={() => {
                const prev = cursorHistory[cursorHistory.length - 1] ?? null
                setCursorHistory((h) => h.slice(0, -1))
                setCursor(prev)
              }}
            >
              Previous
            </Button>
            <Button
              size="sm"
              disabled={!data.pagination.hasMore || !data.pagination.nextCursor}
              aria-label="Next page"
              onClick={() => {
                if (!data.pagination.nextCursor) return
                setCursorHistory((h) => [...h, cursor])
                setCursor(data.pagination.nextCursor)
              }}
            >
              Next
            </Button>
          </div>
        </>
      ) : (
        <EmptyState title="Nothing here yet." />
      )}
    </div>
  )
}