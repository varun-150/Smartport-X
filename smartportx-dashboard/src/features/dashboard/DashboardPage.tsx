// Terminal overview — aggregates live snapshots across container, vessel, gate,
// and yard services, plus a realtime activity feed from the gateway.
//
// The gateway exposes no dedicated dashboard REST endpoint, so the page reads
// four service endpoints (each with honest loading/error/empty states) and shows
// broadcast events as they arrive. No fabricated numbers.

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { containerApi } from '../../api/containerApi'
import { gateApi } from '../../api/gateApi'
import { vesselApi } from '../../api/vesselApi'
import { yardApi } from '../../api/yardApi'
import { formatDateTime, formatNumber, formatPercent } from '../../lib/format'
import { useAsync } from '../../lib/hooks'
import { getErrorMessage } from '../../lib/http'
import { useRealtime } from '../../lib/realtime'
import { DegradedBanner, EmptyState, ErrorPanel, Kicker, Spinner } from '../../ui/primitives'
import { Button } from '../../ui/controls'

interface DashboardMetric {
  label: string
  value: string
  hint: string
  error?: string
}

interface DashboardSnapshot {
  metrics: DashboardMetric[]
  measuredAt: string | null
  warnings: string[]
}

function metricError(label: string, err: unknown): DashboardMetric {
  return {
    label,
    value: '—',
    hint: 'Unavailable',
    error: getErrorMessage(err),
  }
}

async function loadSnapshot(): Promise<DashboardSnapshot> {
  const [containers, vessels, appointments, yard] = await Promise.allSettled([
    containerApi.list({ limit: 1 }),
    vesselApi.list(),
    gateApi.list({ limit: 1 }),
    yardApi.metrics('24h'),
  ])

  const warnings: string[] = []
  const metrics: DashboardMetric[] = []

  if (containers.status === 'fulfilled') {
    metrics.push({
      label: 'Containers',
      value: formatNumber(containers.value.pagination.totalCount),
      hint: 'registered in terminal',
    })
  } else {
    const m = metricError('Containers', containers.reason)
    warnings.push(`Containers: ${m.error}`)
    metrics.push(m)
  }

  if (vessels.status === 'fulfilled') {
    metrics.push({
      label: 'Vessels',
      value: formatNumber(vessels.value.totalCount),
      hint: 'on terminal roster',
    })
  } else {
    const m = metricError('Vessels', vessels.reason)
    warnings.push(`Vessels: ${m.error}`)
    metrics.push(m)
  }

  if (appointments.status === 'fulfilled') {
    metrics.push({
      label: 'Appointments',
      value: formatNumber(appointments.value.pagination.totalCount),
      hint: 'booked at gate',
    })
  } else {
    const m = metricError('Appointments', appointments.reason)
    warnings.push(`Appointments: ${m.error}`)
    metrics.push(m)
  }

  if (yard.status === 'fulfilled') {
    metrics.push({
      label: 'Yard utilization',
      value: formatPercent(yard.value.utilizationRate, { ratio: true }),
      hint:
        yard.value.averageMovesPerHour != null
          ? `${formatNumber(yard.value.averageMovesPerHour)} moves/h`
          : 'Moves/hour unavailable',
    })
  } else {
    const m = metricError('Yard utilization', yard.reason)
    warnings.push(`Yard: ${m.error}`)
    metrics.push(m)
  }

  return {
    metrics,
    measuredAt: yard.status === 'fulfilled' ? yard.value.measuredAt : null,
    warnings,
  }
}

function conciseEvent(payload: unknown): string {
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>
    const title = typeof record.title === 'string' ? record.title : null
    const message = typeof record.message === 'string' ? record.message : null
    const category = typeof record.category === 'string' ? record.category : null
    if (title || message) return [category, title, message].filter(Boolean).join(' · ')
  }
  return 'Dashboard event received'
}

export function DashboardPage() {
  const { data, error, loading, reload } = useAsync(loadSnapshot, [])
  const { status, subscribe } = useRealtime()
  const [events, setEvents] = useState<string[]>([])
  const degraded = status !== 'CONNECTED'

  useEffect(() => {
    const unsubscribe = subscribe('/topic/dashboard/summary', (payload) => {
      setEvents((prev) => [conciseEvent(payload), ...prev].slice(0, 8))
    })
    return unsubscribe
  }, [subscribe])

  return (
    <div className="page">
      <div className="page-intro">
        <Kicker>Dashboard</Kicker>
        <h1>Terminal Overview</h1>
      </div>

      {degraded ? <DegradedBanner /> : null}
      {data?.warnings.length ? (
        <div className="panel" role="status" aria-live="polite" style={{ marginBottom: 16 }}>
          <strong>Some metrics are unavailable.</strong>
          <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
            {data.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {loading ? (
        <Spinner label="Loading snapshot" />
      ) : error ? (
        <ErrorPanel error={error} onRetry={reload} />
      ) : data ? (
        <>
          <section className="kpis" aria-label="Terminal key metrics">
            {data.metrics.map((metric) => (
              <div className="kpi" key={metric.label}>
                <span className="kpi-label">{metric.label}</span>
                <span className="kpi-value">{metric.value}</span>
                <span className="kpi-hint">{metric.hint}</span>
                {metric.error ? <span className="field-error" role="status">{metric.error}</span> : null}
              </div>
            ))}
          </section>

          <section className="grid-2">
            <div className="panel">
              <div className="panel-header">
                <h2 className="panel-title">Live activity</h2>
              </div>
              {events.length === 0 ? (
                <EmptyState
                  title="No live events yet"
                  hint={
                    degraded
                      ? 'Realtime feed unavailable — events appear here when the gateway connection returns.'
                      : 'Waiting for broadcasts on /topic/dashboard/summary.'
                  }
                />
              ) : (
                <ul className="vstack">
                  {events.map((event, index) => (
                    <li key={`${index}-${event}`} style={{ fontSize: 13, color: 'var(--color-ink-2)' }}>
                      {event}
                    </li>
                  ))}
                </ul>
              )}
              {data.measuredAt ? (
                <p style={{ marginTop: 12, fontSize: 12, color: 'var(--color-ink-3)' }}>
                  Yard metrics measured {formatDateTime(data.measuredAt)}.
                </p>
              ) : null}
            </div>

            <div className="panel">
              <div className="panel-header">
                <h2 className="panel-title">Open operations</h2>
              </div>
              <div className="vstack">
                <Link className="btn btn-ghost" to="/containers">Containers</Link>
                <Link className="btn btn-ghost" to="/gate">Gate appointments</Link>
                <Link className="btn btn-ghost" to="/yard">Yard status</Link>
              </div>
            </div>
          </section>
        </>
      ) : null}

      <div style={{ marginTop: 16 }}>
        <Button variant="ghost" size="sm" onClick={reload}>Refresh</Button>
      </div>
    </div>
  )
}
