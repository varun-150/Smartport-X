// Vessels module — fleet register and per-vessel schedule / discharge overview.

import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { buildRegisterVesselPayload, vesselApi } from '../../api/vesselApi'
import { useAuth } from '../../lib/auth'
import { formatDateTime, formatTeu } from '../../lib/format'
import { useAsync } from '../../lib/hooks'
import { getErrorMessage } from '../../lib/http'
import type { VesselStatus, VesselType } from '../../types'
import { Button, Field, Input, Select, Table, type Column } from '../../ui/controls'
import { EmptyState, ErrorPanel, Kicker, Spinner } from '../../ui/primitives'
import { DischargeStatusCell, ScheduleStatusCell, VesselStatusCell } from '../status'
import type { VesselSchedule as VesselScheduleRow, DischargePlanContainer, VesselResponse } from '../../types'

const VESSEL_TYPE_LABEL: Record<VesselType, string> = {
  CONTAINER: 'Container ship',
  BULK: 'Bulk carrier',
  TANKER: 'Tanker',
  GENERAL: 'General cargo',
  ROLL_ON_ROLL_OFF: 'Roll-on/roll-off',
}

const VESSEL_TYPE_OPTIONS = (Object.keys(VESSEL_TYPE_LABEL) as VesselType[]).map((value) => ({
  value,
  label: VESSEL_TYPE_LABEL[value],
}))

const STATUS_OPTIONS: Array<{ value: VesselStatus; label: string }> = [
  { value: 'SCHEDULED', label: 'Scheduled' },
  { value: 'APPROACHING', label: 'Approaching' },
  { value: 'ARRIVED', label: 'Arrived' },
  { value: 'AT_BERTH', label: 'At berth' },
  { value: 'DEPARTED', label: 'Departed' },
]

const scheduleColumns: Column<VesselScheduleRow>[] = [
  { key: 'voyageNumber', header: 'Voyage', accessor: (row) => <span className="mono">{row.voyageNumber}</span> },
  { key: 'berthNumber', header: 'Berth', accessor: (row) => <span className="mono">{row.berthNumber}</span> },
  { key: 'eta', header: 'ETA', accessor: (row) => formatDateTime(row.eta) },
  { key: 'etd', header: 'ETD', accessor: (row) => formatDateTime(row.etd) },
  { key: 'status', header: 'Status', accessor: (row) => <ScheduleStatusCell status={row.status} /> },
]

const dischargeColumns: Column<DischargePlanContainer>[] = [
  { key: 'containerNumber', header: 'Container', accessor: (row) => <span className="mono">{row.containerNumber}</span> },
  { key: 'status', header: 'Status', accessor: (row) => <DischargeStatusCell status={row.status} /> },
  { key: 'targetBlock', header: 'Target', accessor: (row) => row.yardTarget ?? row.actualYardPosition ?? '—' },
  { key: 'stackedAt', header: 'Stacked', accessor: (row) => (row.stackedAt ? formatDateTime(row.stackedAt) : '—') },
]

export function VesselsPage() {
  const { hasRole } = useAuth()
  const [status, setStatus] = useState<VesselStatus | ''>('')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState<{ status?: VesselStatus; search?: string }>({})

  const { data, error, loading, reload } = useAsync(() => vesselApi.list(query), [query])

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next: { status?: VesselStatus; search?: string } = {}
    if (status) next.status = status
    if (search.trim()) next.search = search.trim()
    setQuery(next)
  }

  const columns: Column<VesselResponse>[] = [
    {
      key: 'vesselName',
      header: 'Vessel',
      accessor: (row) => (
        <Link to={`/vessels/${row.id}`}>{row.vesselName}</Link>
      ),
    },
    { key: 'imoNumber', header: 'IMO', accessor: (row) => <span className="mono">{row.imoNumber}</span> },
    {
      key: 'vesselType',
      header: 'Type',
      accessor: (row) => VESSEL_TYPE_LABEL[row.vesselType],
    },
    { key: 'capacityTeu', header: 'Capacity (TEU)', align: 'right', accessor: (row) => formatTeu(row.teuCapacity) },
    { key: 'status', header: 'Status', accessor: (row) => ('currentStatus' in row && row.currentStatus ? <VesselStatusCell status={row.currentStatus as VesselStatus} /> : '—') },
  ]

  return (
    <div className="page">
      <div className="page-intro">
        <Kicker>Fleet</Kicker>
        <h1>Vessels</h1>
        {hasRole(['ADMIN', 'TERMINAL_OP']) ? (
          <Link className="btn btn-ghost btn-sm" to="/vessels/new">Register vessel</Link>
        ) : null}
      </div>

      <form className="filterbar" onSubmit={applyFilters}>
        <label className="field">
          <span className="field-label">Status</span>
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value as VesselStatus | '')}>
            <option value="">All</option>
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Search</span>
          <input
            className="input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name or IMO"
          />
        </label>
        <div className="spacer" />
        <button className="btn btn-primary" type="submit">Apply</button>
      </form>

      {loading ? (
        <Spinner label="Loading vessels" />
      ) : error ? (
        <ErrorPanel error={error} onRetry={reload} />
      ) : data ? (
        <Table
          columns={columns}
          rows={data.items}
          rowKey={(row) => row.id}
          emptyMessage="No vessels match the current filters."
        />
      ) : (
        <EmptyState title="Nothing here yet." />
      )}
    </div>
  )
}

export function VesselDetailPage() {
  const { vesselId } = useParams<'vesselId'>()
  const { data, error, loading, reload } = useAsync(
    () => {
      if (!vesselId) return Promise.reject(new Error('Missing vessel id.'))
      return vesselApi.get(vesselId)
    },
    [vesselId],
  )

  return (
    <div className="page">
      <div className="page-intro">
        <Kicker>Fleet</Kicker>
        <h1>Vessel detail</h1>
        <Link className="btn btn-ghost btn-sm" to="/vessels">Back to fleet</Link>
      </div>

      {loading ? (
        <Spinner label="Loading vessel" />
      ) : error ? (
        <ErrorPanel error={error} onRetry={reload} />
      ) : data ? (
        <div className="vstack">
          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">{data.vessel.vesselName}</h2>
              <span className="mono" style={{ fontSize: 12, color: 'var(--color-ink-3)' }}>
                {data.vessel.imoNumber}
              </span>
            </div>
            <dl className="meta">
              <dt>Type</dt>
              <dd>{VESSEL_TYPE_LABEL[data.vessel.vesselType]}</dd>
              <dt>Capacity</dt>
              <dd>{formatTeu(data.vessel.teuCapacity)}</dd>
              <dt>Status</dt>
              <dd>{data.vessel.currentStatus ? <VesselStatusCell status={data.vessel.currentStatus} /> : '—'}</dd>
              <dt>Registered</dt>
              <dd>{formatDateTime(data.vessel.createdAt)}</dd>
            </dl>
          </div>

          <section>
            <div className="panel-header">
              <h2 className="panel-title">Schedules</h2>
            </div>
            <Table
              columns={scheduleColumns}
              rows={data.schedules}
              rowKey={(row) => row.id}
              emptyMessage="No schedules recorded for this vessel."
            />
          </section>

          <section>
            <div className="panel-header">
              <h2 className="panel-title">Discharge plans</h2>
            </div>
            {data.dischargePlans.length === 0 ? (
              <EmptyState title="No discharge plan recorded for this vessel." />
            ) : (
              <div className="vstack">
                {data.dischargePlans.map((plan) => (
                  <div className="panel" key={plan.id}>
                    <div className="panel-header">
                      <h3 className="panel-title mono">{plan.id}</h3>
                      <span className="mono" style={{ fontSize: 12, color: 'var(--color-ink-3)' }}>
                        {plan.status} · {plan.progress.completionPercentage.toFixed(1)}%
                      </span>
                    </div>
                    <Table
                      columns={dischargeColumns}
                      rows={plan.containers}
                      rowKey={(row) => `${plan.id}-${row.containerNumber}`}
                      emptyMessage="No containers in this discharge plan."
                    />
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <EmptyState title="Vessel not found." hint={`No record for id ${vesselId}.`} />
      )}
    </div>
  )
}

interface VesselDraft {
  imoNumber: string
  vesselName: string
  vesselType: VesselType
  lengthM: string
  beamM: string
  draftM: string
  teuCapacity: string
  flag: string
  operator: string
  callSign: string
}

const EMPTY_VESSEL_DRAFT: VesselDraft = {
  imoNumber: '',
  vesselName: '',
  vesselType: 'CONTAINER',
  lengthM: '',
  beamM: '',
  draftM: '',
  teuCapacity: '',
  flag: '',
  operator: '',
  callSign: '',
}

/** Review-3 feature: register a vessel through the existing service-side RBAC endpoint. */
export function RegisterVesselPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState<VesselDraft>(EMPTY_VESSEL_DRAFT)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const created = await vesselApi.register(buildRegisterVesselPayload({
        imoNumber: form.imoNumber,
        vesselName: form.vesselName,
        vesselType: form.vesselType,
        lengthM: Number(form.lengthM),
        beamM: Number(form.beamM),
        draftM: Number(form.draftM),
        teuCapacity: form.teuCapacity ? Number(form.teuCapacity) : null,
        flag: form.flag,
        operator: form.operator,
        callSign: form.callSign,
      }))
      navigate(`/vessels/${created.id}`)
    } catch (err) {
      setError(getErrorMessage(err))
      setBusy(false)
    }
  }

  function field<K extends keyof VesselDraft>(key: K, value: VesselDraft[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  return (
    <div className="page">
      <div className="page-intro">
        <Kicker>Fleet</Kicker>
        <h1>Register vessel</h1>
        <Link className="btn btn-ghost btn-sm" to="/vessels">Back to fleet</Link>
      </div>

      <form className="vstack" onSubmit={submit} style={{ maxWidth: 560 }}>
        <Field label="IMO number" hint="Format: IMO followed by seven digits.">
          <Input
            value={form.imoNumber}
            onChange={(e) => field('imoNumber', e.target.value.toUpperCase())}
            required
            pattern="IMO[0-9]{7}"
            maxLength={10}
            placeholder="IMO1234567"
          />
        </Field>
        <Field label="Vessel name">
          <Input value={form.vesselName} onChange={(e) => field('vesselName', e.target.value)} required minLength={1} />
        </Field>
        <Field label="Vessel type">
          <Select value={form.vesselType} onChange={(e) => field('vesselType', e.target.value as VesselType)}>
            {VESSEL_TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Length (m)">
          <Input type="number" value={form.lengthM} onChange={(e) => field('lengthM', e.target.value)} required min="0.01" step="any" />
        </Field>
        <Field label="Beam (m)">
          <Input type="number" value={form.beamM} onChange={(e) => field('beamM', e.target.value)} required min="0.01" step="any" />
        </Field>
        <Field label="Draft (m)">
          <Input type="number" value={form.draftM} onChange={(e) => field('draftM', e.target.value)} required min="0.01" step="any" />
        </Field>
        <Field label="TEU capacity (optional)">
          <Input type="number" value={form.teuCapacity} onChange={(e) => field('teuCapacity', e.target.value)} min="0" step="1" />
        </Field>
        <Field label="Flag (optional)">
          <Input value={form.flag} onChange={(e) => field('flag', e.target.value)} maxLength={80} />
        </Field>
        <Field label="Operator (optional)">
          <Input value={form.operator} onChange={(e) => field('operator', e.target.value)} maxLength={120} />
        </Field>
        <Field label="Call sign (optional)">
          <Input value={form.callSign} onChange={(e) => field('callSign', e.target.value)} maxLength={40} />
        </Field>

        {error ? <span className="field-error" role="alert">{error}</span> : null}

        <div className="hstack">
          <Button variant="primary" type="submit" disabled={busy}>
            {busy ? 'Registering…' : 'Register vessel'}
          </Button>
          <Link className="btn btn-ghost" to="/vessels">Cancel</Link>
        </div>
      </form>
    </div>
  )
}