// Admin gate-quota controls: list windows for a date and adjust a cap. ADMIN only at both
// route and service layers; the backend derives adjustment attribution from the JWT.

import { useState, type FormEvent } from 'react'
import { buildAdjustQuotaPayload, quotaApi } from '../../api/quotaApi'
import { formatDateTime, formatTime } from '../../lib/format'
import { useAsync } from '../../lib/hooks'
import { getErrorMessage } from '../../lib/http'
import type { AppointmentType, QuotaResponse } from '../../types'
import { Button, Field, Input, Modal, Table, type Column } from '../../ui/controls'
import { ErrorPanel, Kicker, Spinner } from '../../ui/primitives'

const TYPE_LABEL: Record<AppointmentType, string> = {
  PICKUP: 'Pickup',
  DELIVERY: 'Delivery',
  INSPECTION: 'Inspection',
  MAINTENANCE: 'Maintenance',
  EMPTY_RETURN: 'Empty return',
}

interface QuotaAction {
  quota: QuotaResponse
  newCap: string
  reason: string
  busy: boolean
  error: string | null
}

export function QuotasPage() {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [reloadToken, setReloadToken] = useState(0)
  const [action, setAction] = useState<QuotaAction | null>(null)
  const { data, error, loading, reload } = useAsync(
    () => quotaApi.list(date),
    [date, reloadToken],
  )

  const columns: Column<QuotaResponse>[] = [
    { key: 'date', header: 'Date', accessor: (row) => row.appointmentDate },
    {
      key: 'window',
      header: 'Window',
      accessor: (row) => `${formatTime(row.timeSlotStart)}–${formatTime(row.timeSlotEnd)}`,
    },
    { key: 'lane', header: 'Lane', accessor: (row) => row.gateLane },
    { key: 'type', header: 'Type', accessor: (row) => TYPE_LABEL[row.appointmentType] },
    { key: 'reserved', header: 'Reserved', align: 'right', accessor: (row) => row.reservedCount },
    { key: 'cap', header: 'Cap', align: 'right', accessor: (row) => row.totalAppointments },
    { key: 'available', header: 'Available', align: 'right', accessor: (row) => row.availableSlots },
    { key: 'dynamic', header: 'Adjusted', accessor: (row) => (row.dynamic ? 'Yes' : 'No') },
    { key: 'updated', header: 'Updated', accessor: (row) => formatDateTime(row.updatedAt) },
    {
      key: 'actions',
      header: 'Actions',
      accessor: (row) => (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setAction({ quota: row, newCap: String(row.totalAppointments), reason: '', busy: false, error: null })}
        >
          Adjust
        </Button>
      ),
    },
  ]

  function applyDate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (date) setReloadToken((n) => n + 1)
  }

  async function save() {
    if (!action) return
    const cap = Number(action.newCap)
    if (!Number.isInteger(cap) || cap < 0) {
      setAction({ ...action, error: 'Cap must be a whole number of 0 or more.' })
      return
    }
    setAction({ ...action, busy: true, error: null })
    try {
      await quotaApi.adjust(action.quota.quotaId, buildAdjustQuotaPayload({
        newMaxAppointments: cap,
        reason: action.reason,
      }))
      setAction(null)
      setReloadToken((n) => n + 1)
    } catch (err) {
      setAction((current) => (current ? { ...current, busy: false, error: getErrorMessage(err) } : null))
    }
  }

  return (
    <div className="page">
      <div className="page-intro">
        <Kicker>Administration</Kicker>
        <h1>Gate quotas</h1>
      </div>

      <form className="filterbar" onSubmit={applyDate}>
        <Field label="Appointment date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <div className="spacer" />
        <Button variant="primary" type="submit">Apply</Button>
      </form>

      {loading ? (
        <Spinner label="Loading gate quotas" />
      ) : error ? (
        <ErrorPanel error={error} onRetry={reload} />
      ) : (
        <Table
          columns={columns}
          rows={data?.data ?? []}
          rowKey={(row) => row.quotaId}
          emptyMessage="No quota windows exist for this date."
        />
      )}

      <Modal
        open={action != null}
        title="Adjust gate quota"
        onClose={() => (action?.busy ? undefined : setAction(null))}
        footer={action ? (
          <div className="hstack" style={{ justifyContent: 'flex-end' }}>
            <Button variant="ghost" onClick={() => setAction(null)} disabled={action.busy}>Close</Button>
            <Button variant="primary" onClick={save} disabled={action.busy}>
              {action.busy ? 'Saving…' : 'Save adjustment'}
            </Button>
          </div>
        ) : null}
      >
        {action ? (
          <div className="vstack">
            <p className="mono" style={{ fontSize: 12, color: 'var(--color-ink-3)' }}>
              {action.quota.quotaId} · {action.quota.appointmentDate}
            </p>
            <Field label="New maximum appointments" hint={`Current bookings: ${action.quota.reservedCount}.`}>
              <Input
                type="number"
                min="0"
                step="1"
                value={action.newCap}
                onChange={(e) => setAction({ ...action, newCap: e.target.value })}
              />
            </Field>
            <Field label="Reason (optional)">
              <Input
                value={action.reason}
                onChange={(e) => setAction({ ...action, reason: e.target.value })}
                maxLength={200}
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
