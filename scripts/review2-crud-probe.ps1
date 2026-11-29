<#
.SYNOPSIS
Repeatable, non-destructive Review-2 CRUD/API probe through the SmartPortX gateway.

.DESCRIPTION
Reads demo credentials from CI configuration or environment variables, logs in once,
records HTTP status codes for representative read/validate operations, and records
application-table row counts from the running PostgreSQL container.

No credentials, tokens, private keys, or raw response bodies are written to output.
No records are deleted, truncated, or overwritten by this script.
#>
[CmdletBinding()]
param(
    [string]$ApiUrl = 'http://localhost:8080',
    [string]$CiPath = '',
    [string]$EvidenceDir = (Join-Path $env:TEMP 'opencode\review2-crud')
)

$ErrorActionPreference = 'Stop'
if (-not $CiPath) {
    $scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
    $CiPath = Join-Path $scriptDir '..\.github\workflows\ci.yml'
}
New-Item -ItemType Directory -Force -Path $EvidenceDir | Out-Null

function Get-CiValue([string]$name) {
    if (-not (Test-Path $CiPath)) { return '' }
    $line = Get-Content $CiPath | Where-Object { $_ -match ('^\s*' + [regex]::Escape($name) + ':\s*(.+)$') } | Select-Object -First 1
    if (-not $line) { return '' }
    return (($line -replace ('^\s*' + [regex]::Escape($name) + ':\s*'), '').Trim())
}

function Get-ProbeCredential([string]$name, [string]$fallbackName) {
    $envValue = Get-Item "Env:$name" -ErrorAction SilentlyContinue
    if ($envValue -and $envValue.Value) { return $envValue.Value }
    $ciValue = Get-CiValue $fallbackName
    return $ciValue
}

$adminUser = Get-ProbeCredential 'QA_ADMIN_USER' 'QA_ADMIN_USER'
$adminPass = Get-ProbeCredential 'QA_ADMIN_PASS' 'QA_ADMIN_PASS'
if (-not $adminUser -or -not $adminPass) {
    throw 'QA_ADMIN_USER/QA_ADMIN_PASS must be available from the environment or CI configuration.'
}

function Invoke-Probe {
    param(
        [Parameter(Mandatory = $true)][ValidateSet('GET', 'POST', 'PUT', 'PATCH', 'DELETE')][string]$Method,
        [Parameter(Mandatory = $true)][string]$Path,
        [hashtable]$Headers = @{},
        [object]$Body
    )
    $uri = $ApiUrl + $Path
    try {
        if ($null -ne $Body) {
            $json = $Body | ConvertTo-Json -Depth 12 -Compress
            $response = Invoke-WebRequest -Method $Method -Uri $uri -Headers $Headers -Body $json -ContentType 'application/json' -UseBasicParsing -TimeoutSec 30
        } else {
            $response = Invoke-WebRequest -Method $Method -Uri $uri -Headers $Headers -UseBasicParsing -TimeoutSec 30
        }
        return [int]$response.StatusCode
    } catch {
        if ($_.Exception.Response) { return [int]$_.Exception.Response.StatusCode }
        return 0
    }
}

function Invoke-Json {
    param(
        [Parameter(Mandatory = $true)][ValidateSet('GET', 'POST', 'PUT')][string]$Method,
        [Parameter(Mandatory = $true)][string]$Path,
        [hashtable]$Headers = @{},
        [object]$Body
    )
    if ($null -ne $Body) {
        return Invoke-RestMethod -Method $Method -Uri ($ApiUrl + $Path) -Headers $Headers -Body ($Body | ConvertTo-Json -Depth 12 -Compress) -ContentType 'application/json' -TimeoutSec 30
    }
    return Invoke-RestMethod -Method $Method -Uri ($ApiUrl + $Path) -Headers $Headers -TimeoutSec 30
}

function First-Id([object]$payload) {
    if (-not $payload) { return '' }
    $data = $payload
    if ($payload.PSObject.Properties.Name -contains 'data') { $data = $payload.data }
    elseif ($payload.PSObject.Properties.Name -contains 'items') { $data = $payload.items }
    if ($data -is [array] -and $data.Count -gt 0) {
        $row = $data[0]
        foreach ($key in @('id', 'containerId', 'vesselId', 'appointmentId', 'userId', 'quotaId')) {
            if ($row.PSObject.Properties.Name -contains $key) { return [string]$row.$key }
        }
    }
    return ''
}

$results = New-Object System.Collections.Generic.List[object]
function Add-Result([string]$entity, [string]$operation, [string]$method, [string]$path, [int]$status, [string]$note) {
    $results.Add([pscustomobject]@{
        entity = $entity
        operation = $operation
        method = $method
        path = $path
        status = $status
        note = $note
    })
}

Add-Result 'auth' 'unauthenticated read denied' 'GET' '/api/v1/containers?limit=1' (Invoke-Probe -Method GET -Path '/api/v1/containers?limit=1') 'expected 401'
Add-Result 'auth' 'public JWKS' 'GET' '/api/v1/auth/jwks' (Invoke-Probe -Method GET -Path '/api/v1/auth/jwks') 'expected 200'

$viewerUser = Get-ProbeCredential 'QA_VIEWER_USER' 'QA_VIEWER_USER'
$viewerPass = Get-ProbeCredential 'QA_VIEWER_PASS' 'QA_VIEWER_PASS'
if (-not $viewerUser -or -not $viewerPass) {
    throw 'QA_VIEWER_USER/QA_VIEWER_PASS must be available from the environment or CI configuration.'
}

$login = Invoke-Json -Method POST -Path '/api/v1/auth/login' -Body @{ username = $adminUser; password = $adminPass }
$token = [string]$login.accessToken
if (-not $token) { throw 'Login did not return an access token.' }
$auth = @{ Authorization = ('Bearer ' + $token) }
Add-Result 'auth' 'admin login' 'POST' '/api/v1/auth/login' 200 'token held in memory only'

$viewerLogin = Invoke-Json -Method POST -Path '/api/v1/auth/login' -Body @{ username = $viewerUser; password = $viewerPass }
$viewerToken = [string]$viewerLogin.accessToken
if (-not $viewerToken) { throw 'Viewer login did not return an access token.' }
$viewerAuth = @{ Authorization = ('Bearer ' + $viewerToken) }
Add-Result 'auth' 'viewer login' 'POST' '/api/v1/auth/login' 200 'token held in memory only'

$users = Invoke-Json -Method GET -Path '/api/v1/users?limit=1' -Headers $auth
$userId = First-Id $users
$containers = Invoke-Json -Method GET -Path '/api/v1/containers?limit=1' -Headers $auth
$containerId = First-Id $containers
$vessels = Invoke-Json -Method GET -Path '/api/v1/vessels' -Headers $auth
$vesselId = First-Id $vessels
$appointments = Invoke-Json -Method GET -Path '/api/v1/appointments?limit=1' -Headers $auth
$appointmentId = First-Id $appointments
$quotaDate = [DateTime]::UtcNow.ToString('yyyy-MM-dd')
$quotas = Invoke-Json -Method GET -Path ('/api/v1/quotas?date=' + $quotaDate) -Headers $auth
$quotaId = First-Id $quotas
$testimonials = Invoke-Json -Method GET -Path '/api/v1/testimonials' -Headers $auth
$testimonialId = First-Id $testimonials

Add-Result 'users' 'read page' 'GET' '/api/v1/users?limit=1' (Invoke-Probe -Method GET -Path '/api/v1/users?limit=1' -Headers $auth) 'cursor pagination'
if ($userId) {
    Add-Result 'users' 'read detail' 'GET' ('/api/v1/users/' + $userId) (Invoke-Probe -Method GET -Path ('/api/v1/users/' + $userId) -Headers $auth) 'resolved from list'
}
Add-Result 'authorization' 'viewer may read containers' 'GET' '/api/v1/containers?limit=1' (Invoke-Probe -Method GET -Path '/api/v1/containers?limit=1' -Headers $viewerAuth) 'expected 200'
Add-Result 'authorization' 'viewer cannot create containers' 'POST' '/api/v1/containers' (Invoke-Probe -Method POST -Path '/api/v1/containers' -Headers $viewerAuth -Body @{ containerNumber = 'MSKU0000001'; containerType = '20DC'; owner = 'QA'; weight = 1000 }) 'expected 403; no record created'
Add-Result 'authorization' 'viewer cannot read users' 'GET' '/api/v1/users?limit=1' (Invoke-Probe -Method GET -Path '/api/v1/users?limit=1' -Headers $viewerAuth) 'expected 403'
Add-Result 'authorization' 'viewer cannot create testimonials' 'POST' '/api/v1/testimonials' (Invoke-Probe -Method POST -Path '/api/v1/testimonials' -Headers $viewerAuth -Body @{ name = 'QA Noop'; message = 'Authorization probe'; rating = 5 }) 'expected 403; no record created'
Add-Result 'authorization' 'viewer cannot optimize yard' 'POST' '/api/v1/yard/optimize' (Invoke-Probe -Method POST -Path '/api/v1/yard/optimize' -Headers $viewerAuth -Body @{ strategy = 'BALANCED' }) 'expected 403; no mutation'
Add-Result 'authorization' 'viewer cannot parse EDIFACT' 'POST' '/api/v1/integration/edifact/parse' (Invoke-Probe -Method POST -Path '/api/v1/integration/edifact/parse' -Headers $viewerAuth -Body @{ messageType = 'COPRAR'; rawMessage = 'QA-NOOP' }) 'expected 403; no record created'

Add-Result 'containers' 'read page' 'GET' '/api/v1/containers?limit=1' (Invoke-Probe -Method GET -Path '/api/v1/containers?limit=1' -Headers $auth) 'cursor pagination'
if ($containerId) {
    Add-Result 'containers' 'read detail' 'GET' ('/api/v1/containers/' + $containerId) (Invoke-Probe -Method GET -Path ('/api/v1/containers/' + $containerId) -Headers $auth) 'resolved from list'
    Add-Result 'containers' 'read movement history' 'GET' ('/api/v1/containers/' + $containerId + '/movements') (Invoke-Probe -Method GET -Path ('/api/v1/containers/' + $containerId + '/movements') -Headers $auth) 'Review-3 detail-page history path'
}
Add-Result 'containers' 'invalid create rejected' 'POST' '/api/v1/containers' (Invoke-Probe -Method POST -Path '/api/v1/containers' -Headers $auth -Body @{ containerNumber = 'MSKU0000000'; containerType = '20DC'; owner = 'QA'; weight = 1000 }) 'expected 4xx; invalid ISO 6346 check digit'

Add-Result 'yard' 'read layout' 'GET' '/api/v1/yard/layout' (Invoke-Probe -Method GET -Path '/api/v1/yard/layout' -Headers $auth) 'authoritative layout'
Add-Result 'yard' 'read blocks' 'GET' '/api/v1/yard/blocks' (Invoke-Probe -Method GET -Path '/api/v1/yard/blocks' -Headers $auth) 'persisted blocks'
Add-Result 'yard' 'read equipment' 'GET' '/api/v1/yard/equipment' (Invoke-Probe -Method GET -Path '/api/v1/yard/equipment' -Headers $auth) 'persisted equipment'
Add-Result 'yard' 'read metrics' 'GET' '/api/v1/yard/metrics?period=24h' (Invoke-Probe -Method GET -Path '/api/v1/yard/metrics?period=24h' -Headers $auth) 'service-computed metrics'

Add-Result 'gate' 'read appointments' 'GET' '/api/v1/appointments?limit=1' (Invoke-Probe -Method GET -Path '/api/v1/appointments?limit=1' -Headers $auth) 'cursor pagination'
if ($appointmentId) {
    Add-Result 'gate' 'read appointment detail' 'GET' ('/api/v1/appointments/' + $appointmentId) (Invoke-Probe -Method GET -Path ('/api/v1/appointments/' + $appointmentId) -Headers $auth) 'resolved from list'
}
Add-Result 'gate' 'read queue' 'GET' '/api/v1/gate/queue' (Invoke-Probe -Method GET -Path '/api/v1/gate/queue' -Headers $auth) 'queue snapshot'
Add-Result 'gate' 'read quotas' 'GET' ('/api/v1/quotas?date=' + $quotaDate) (Invoke-Probe -Method GET -Path ('/api/v1/quotas?date=' + $quotaDate) -Headers $auth) 'Review-3 UI sends an explicit date; no stale backend default'
if ($quotaId) {
    Add-Result 'gate' 'invalid quota cap rejected' 'POST' ('/api/v1/quotas/' + $quotaId + '/adjust') (Invoke-Probe -Method POST -Path ('/api/v1/quotas/' + $quotaId + '/adjust') -Headers $auth -Body @{ newMaxAppointments = -1; reason = 'QA validation probe' }) 'expected 422; no mutation'
    Add-Result 'authorization' 'viewer cannot adjust quotas' 'POST' ('/api/v1/quotas/' + $quotaId + '/adjust') (Invoke-Probe -Method POST -Path ('/api/v1/quotas/' + $quotaId + '/adjust') -Headers $viewerAuth -Body @{ newMaxAppointments = 0; reason = 'QA authorization probe' }) 'expected 403; no mutation'
}
Add-Result 'gate' 'read-only preview' 'POST' '/api/v1/appointments/preview' (Invoke-Probe -Method POST -Path '/api/v1/appointments/preview' -Headers $auth -Body @{ truckingCompany = 'QA Preview'; truckLicensePlate = 'QA-0001'; driverName = 'QA Driver'; driverLicense = 'DL-QA-0001'; appointmentType = 'DROP_OFF'; containerNumber = 'TSTU2565133'; preferredTimeSlot = '2026-11-30T09:00:00Z' }) 'expected 200; preview does not create an appointment'

Add-Result 'vessels' 'read fleet' 'GET' '/api/v1/vessels' (Invoke-Probe -Method GET -Path '/api/v1/vessels' -Headers $auth) 'authorization via vessels.read/ADMIN'
Add-Result 'vessels' 'invalid IMO rejected' 'POST' '/api/v1/vessels' (Invoke-Probe -Method POST -Path '/api/v1/vessels' -Headers $auth -Body @{ imoNumber = 'INVALID'; vesselName = 'QA Noop'; vesselType = 'CONTAINER'; lengthM = 1; beamM = 1; draftM = 1 }) 'expected 4xx; no record created'
if ($vesselId) {
    Add-Result 'vessels' 'read detail' 'GET' ('/api/v1/vessels/' + $vesselId) (Invoke-Probe -Method GET -Path ('/api/v1/vessels/' + $vesselId) -Headers $auth) 'resolved from list'
    Add-Result 'vessels' 'read schedules' 'GET' ('/api/v1/vessels/' + $vesselId + '/schedules') (Invoke-Probe -Method GET -Path ('/api/v1/vessels/' + $vesselId + '/schedules') -Headers $auth) 'nested schedule list'
}

Add-Result 'integration' 'customs read' 'GET' '/api/v1/integration/customs/status/TSTU2565133' (Invoke-Probe -Method GET -Path '/api/v1/integration/customs/status/TSTU2565133' -Headers $auth) 'seeded customs decision'
Add-Result 'integration' 'gate-out validation' 'GET' '/api/v1/integration/customs/gate-out/TSTU2565133/validate' (Invoke-Probe -Method GET -Path '/api/v1/integration/customs/gate-out/TSTU2565133/validate' -Headers $auth) 'seeded release decision'

Add-Result 'notifications' 'read preferences' 'GET' '/api/v1/notifications/preferences' (Invoke-Probe -Method GET -Path '/api/v1/notifications/preferences' -Headers $auth) 'subject-derived ownership'
Add-Result 'testimonials' 'read list' 'GET' '/api/v1/testimonials' (Invoke-Probe -Method GET -Path '/api/v1/testimonials' -Headers $auth) 'authenticated read'
if ($testimonialId) {
    Add-Result 'testimonials' 'read detail' 'GET' ('/api/v1/testimonials/' + $testimonialId) (Invoke-Probe -Method GET -Path ('/api/v1/testimonials/' + $testimonialId) -Headers $auth) 'resolved from list'
}

$countSql = @'
SELECT 'identity.users', count(*) FROM smartportx_identity.users
UNION ALL SELECT 'container.containers', count(*) FROM smartportx_container.containers
UNION ALL SELECT 'container.movements', count(*) FROM smartportx_container.container_movements
UNION ALL SELECT 'yard.blocks', count(*) FROM smartportx_yard.yard_blocks
UNION ALL SELECT 'yard.equipment', count(*) FROM smartportx_yard.yard_equipment
UNION ALL SELECT 'gate.appointments', count(*) FROM smartportx_gate.appointments
UNION ALL SELECT 'gate.transactions', count(*) FROM smartportx_gate.gate_transactions
UNION ALL SELECT 'gate.quotas', count(*) FROM smartportx_gate.appointment_quotas
UNION ALL SELECT 'vessel.vessels', count(*) FROM smartportx_vessel.vessels
UNION ALL SELECT 'vessel.schedules', count(*) FROM smartportx_vessel.vessel_schedules
UNION ALL SELECT 'vessel.discharge_plans', count(*) FROM smartportx_vessel.discharge_plans
UNION ALL SELECT 'integration.iot_readings', count(*) FROM smartportx_integration.iot_readings
UNION ALL SELECT 'integration.edifact_messages', count(*) FROM smartportx_integration.edifact_messages
UNION ALL SELECT 'integration.customs_status', count(*) FROM smartportx_integration.customs_status
UNION ALL SELECT 'notification.testimonials', count(*) FROM smartportx_notification.testimonials
UNION ALL SELECT 'notification.preferences', count(*) FROM smartportx_notification.notification_preferences
ORDER BY 1;
'@
$dbOutput = $countSql | docker exec -i smartportx-postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tA'
$counts = [ordered]@{}
foreach ($line in $dbOutput) {
    if ($line -match '^\s*([^|]+?)\s*\|\s*(\d+)\s*$') { $counts[$matches[1]] = [int]$matches[2] }
}

$summary = [pscustomobject]@{
    generatedAtUtc = [DateTime]::UtcNow.ToString('o')
    apiUrl = $ApiUrl
    probes = $results.ToArray()
    dbCounts = $counts
}
$outPath = Join-Path $EvidenceDir 'crud-probe.json'
$summary | ConvertTo-Json -Depth 8 | Set-Content -Path $outPath -Encoding UTF8
Write-Output ('CRUD_PROBE_EVIDENCE=' + $outPath)
Write-Output ('PROBES=' + $results.Count)
