import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { gateApi } from '../../api/gateApi'
import { formatDateTime } from '../../lib/format'
import { useAsync } from '../../lib/hooks'
import { getErrorMessage } from '../../lib/http'
import type { AppointmentQuery, AppointmentResponse, AppointmentStatus, AppointmentType } from '../../types'
import { Button, Field, Input, Modal, Select, Table, type Column } from '../../ui/controls'
import { EmptyState, ErrorPanel, Kicker, Spinner } from '../../ui/primitives'
import { AppointmentStatusCell } from '../status'

const PAGE_SIZE = 20

const STATUS_OPTIONS: Array<{ value: AppointmentStatus; label: string }> = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'CHECKED_IN', label: 'Checked in' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'NO_SHOW', label: 'No show' },
]

const TYPE_OPTIONS: Array<{ value: AppointmentType; label: string }> = [
  { value: 'PICKUP', label: 'Pickup' },
  { value: 'DELIVERY', label: 'Delivery' },
  { value: 'INSPECTION', label: 'Inspection' },
  { value: 'MAINTENANCE', label: 'Maintenance' },
  { value: 'EMPTY_RETURN', label: 'Empty return' },
]

interface ActionState {
  appointment: AppointmentResponse
  reason: string
  busy: boolean
  error: string | null
}

export function GatePage() {
  const [status, setStatus] = useState<AppointmentStatus | ''>('')
  const [type, setType] = useState<AppointmentType | ''>('')
  const [company, setCompany] = useState('')
  const [date, setDate] = useState('')
  const [query, setQuery] = useState<AppointmentQuery>({})
  const [cursor, setCursor] = useState<string | null>(null)
  const [cursorHistory, setCursorHistory] = useState<Array<string | null>>([])
  const [action, setAction] = useState<ActionState | null>(null)
  const [saved, setSaved] = useState(0)

  const { data, error, loading, reload } = useAsync(
    () => gateApi.list({ ...query, limit: PAGE_SIZE, ...(cursor ? { cursor } : {}) }),
    [query, cursor, saved],
  )

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next: AppointmentQuery = {}
    if (status) next.status = status
    if (type) next.type = type
    if (company.trim()) next.company = company.trim()
    if (date) next.date = date
    setQuery(next)
    setCursor(null)
    setCursorHistory([])
  }

  async function runAction() {
    if (!action) return
    const appointment = action.appointment
    setAction((prev) => (prev ? { ...prev, busy: true, error: null } : prev))
    try {
      const reason = action.reason.trim()
      await gateApi.cancel(appointment.appointmentId, reason ? { reason } : {})
      setAction(null)
      setSaved((n) => n + 1)
    } catch (err) {
      setAction((prev) => (prev ? { ...prev, busy: false, error: getErrorMessage(err) } : prev))
    }
  }

  const columns: Column<AppointmentResponse>[] = [
    {
      key: 'appointmentId',
      header: 'Appointment',
      accessor: (row) => <span className="mono">{row.appointmentId}</span>,
    },
    {
      key: 'containerNumber',
      header: 'Container',
      accessor: (row) => <span className="mono">{row.containerNumber ?? '—'}</span>,
    },
    {
      key: 'type',
      header: 'Type',
      accessor: (row) => TYPE_OPTIONS.find((o) => o.value === row.appointmentType)?.label ?? row.appointmentType,
    },
    { key: 'company', header: 'Company', accessor: (row) => row.truckingCompany },
    { key: 'scheduledFor', header: 'Scheduled', accessor: (row) => formatDateTime(row.preferredTimeSlot) },
    { key: 'status', header: 'Status', accessor: (row) => <AppointmentStatusCell status={row.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      accessor: (row) =>
        row.status === 'PENDING' || row.status === 'CONFIRMED' ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setAction({ appointment: row, reason: '', busy: false, error: null })}
          >
            Cancel
          </Button>
        ) : null,
    },
  ]

  return (
    <div className="page">
      <div className="page-intro">
        <Kicker>Gate</Kicker>
        <h1>Appointments</h1>
        <Link className="btn btn-ghost btn-sm" to="/gate/book">Book appointment</Link>
      </div>

      <form className="filterbar" onSubmit={applyFilters}>
        <Field label="Status">
          <Select value={status} onChange={(e) => setStatus(e.target.value as AppointmentStatus | '')}>
            <option value="">All</option>
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Type">
          <Select value={type} onChange={(e) => setType(e.target.value as AppointmentType | '')}>
            <option value="">All</option>
            {TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Company">
          <Input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Trucking company" />
        </Field>
        <Field label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <div className="spacer" />
        <Button variant="primary" type="submit">Apply</Button>
      </form>

      {loading ? (
        <Spinner label="Loading appointments" />
      ) : error ? (
        <ErrorPanel error={error} onRetry={reload} />
      ) : data ? (
        <>
          <Table
            columns={columns}
            rows={data.data}
            rowKey={(row) => row.appointmentId}
            emptyMessage="No appointments match the current filters."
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

      <Modal
        open={action != null}
        title="Cancel appointment"
        onClose={() => (action?.busy ? undefined : setAction(null))}
        footer={
          action ? (
            <div className="hstack" style={{ justifyContent: 'flex-end' }}>
              <Button variant="ghost" onClick={() => setAction(null)} disabled={action.busy}>Close</Button>
              <Button variant="danger" disabled={action.busy} onClick={runAction}>
                {action.busy ? 'Cancelling…' : 'Cancel appointment'}
              </Button>
            </div>
          ) : null
        }
      >
        {action ? (
          <div className="vstack">
            <p style={{ fontSize: 14, color: 'var(--color-ink-2)' }}>
              <span className="mono">{action.appointment.appointmentId}</span>
              {action.appointment.containerNumber ? <> · <span className="mono">{action.appointment.containerNumber}</span></> : null}
            </p>
            <Field label="Reason" hint="Optional cancellation reason sent to the backend.">
              <Input
                value={action.reason}
                onChange={(e) => setAction({ ...action, reason: e.target.value })}
                placeholder="Reason (optional)"
              />
            </Field>
            {action.error ? <span className="field-error" role="alert">{action.error}</span> : null}
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

interface BookDraft {
  truckingCompany: string
  truckLicensePlate: string
  driverName: string
  appointmentType: AppointmentType
  containerNumber: string
  preferredTimeSlot: string
  gateLane: string
}

const EMPTY_BOOK: BookDraft = {
  truckingCompany: '',
  truckLicensePlate: '',
  driverName: '',
  appointmentType: 'PICKUP',
  containerNumber: '',
  preferredTimeSlot: '',
  gateLane: '',
}

export function BookAppointmentPage() {
  const navigate = useNavigate()
  const [draft, setDraft] = useState<BookDraft>(EMPTY_BOOK)
  const [preview, setPreview] = useState<{ available: boolean; availableSlots: number; suggestedSlot: string | null; confirmationNumber: string | null; estimatedCost: number } | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [bookError, setBookError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handlePreview() {
    if (!draft.preferredTimeSlot) return
    setPreviewLoading(true)
    setPreviewError(null)
    try {
      const result = await gateApi.preview({
        appointmentType: draft.appointmentType,
        preferredTimeSlot: new Date(draft.preferredTimeSlot).toISOString(),
        ...(draft.containerNumber.trim() ? { containerNumber: draft.containerNumber.trim() } : {}),
      })
      setPreview({
        available: result.available,
        availableSlots: result.availableSlots,
        suggestedSlot: result.suggestedSlot,
        confirmationNumber: result.confirmationNumber,
        estimatedCost: result.estimatedCost,
      })
    } catch (err) {
      setPreviewError(getErrorMessage(err))
      setPreview(null)
    } finally {
      setPreviewLoading(false)
    }
  }

  async function handleBook(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setBookError(null)
    try {
      const result = await gateApi.book({
        truckingCompany: draft.truckingCompany.trim(),
        truckLicensePlate: draft.truckLicensePlate.trim(),
        appointmentType: draft.appointmentType,
        preferredTimeSlot: new Date(draft.preferredTimeSlot).toISOString(),
        ...(draft.driverName.trim() ? { driverName: draft.driverName.trim() } : {}),
        ...(draft.containerNumber.trim() ? { containerNumber: draft.containerNumber.trim() } : {}),
        ...(draft.gateLane.trim() ? { gateLane: draft.gateLane.trim() } : {}),
      })
      navigate('/gate', { state: { booked: result.appointmentId } })
    } catch (err) {
      setBookError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <div className="page-intro">
        <Kicker>Gate</Kicker>
        <h1>Book appointment</h1>
      </div>

      <form className="vstack" onSubmit={handleBook} style={{ maxWidth: 520 }}>
        <Field label="Trucking company">
          <Input value={draft.truckingCompany} onChange={(e) => setDraft({ ...draft, truckingCompany: e.target.value })} required />
        </Field>

        <Field label="Truck license plate">
          <Input value={draft.truckLicensePlate} onChange={(e) => setDraft({ ...draft, truckLicensePlate: e.target.value })} required />
        </Field>

        <Field label="Driver name">
          <Input value={draft.driverName} onChange={(e) => setDraft({ ...draft, driverName: e.target.value })} />
        </Field>

        <Field label="Operation">
          <Select value={draft.appointmentType} onChange={(e) => setDraft({ ...draft, appointmentType: e.target.value as AppointmentType })}>
            {TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
        </Field>

        <Field label="Container number">
          <Input value={draft.containerNumber} onChange={(e) => setDraft({ ...draft, containerNumber: e.target.value })} placeholder="Optional for some appointment types" />
        </Field>

        <Field label="Preferred time slot" hint="Local time — converted to UTC before submission.">
          <Input type="datetime-local" value={draft.preferredTimeSlot} onChange={(e) => setDraft({ ...draft, preferredTimeSlot: e.target.value })} required />
        </Field>

        <Field label="Gate lane">
          <Input value={draft.gateLane} onChange={(e) => setDraft({ ...draft, gateLane: e.target.value })} placeholder="optional" />
        </Field>

        <div className="hstack">
          <Button type="button" variant="ghost" disabled={previewLoading || !draft.preferredTimeSlot} onClick={handlePreview}>
            {previewLoading ? 'Checking…' : 'Check slot availability'}
          </Button>
        </div>

        {previewError ? <span className="field-error" role="alert">{previewError}</span> : null}
        {preview ? (
          <div className="panel" style={{ borderLeftColor: preview.available ? 'var(--color-ok)' : 'var(--color-danger)', borderLeftWidth: 3, borderLeftStyle: 'solid' }}>
            <dl className="meta">
              <dt>Available</dt><dd>{preview.available ? 'Yes' : 'No'}</dd>
              <dt>Available slots</dt><dd>{preview.availableSlots}</dd>
              <dt>Suggested slot</dt><dd>{preview.suggestedSlot ? formatDateTime(preview.suggestedSlot) : '—'}</dd>
              <dt>Confirmation</dt><dd>{preview.confirmationNumber ?? '—'}</dd>
              <dt>Estimated cost</dt><dd>{preview.estimatedCost}</dd>
            </dl>
          </div>
        ) : null}

        {bookError ? <span className="field-error" role="alert">{bookError}</span> : null}

        <div className="hstack">
          <Button variant="primary" type="submit" disabled={busy || !draft.truckingCompany.trim() || !draft.truckLicensePlate.trim() || !draft.preferredTimeSlot}>
            {busy ? 'Booking…' : 'Book appointment'}
          </Button>
          <Link className="btn btn-ghost" to="/gate">Back</Link>
        </div>
      </form>
    </div>
  )
}
