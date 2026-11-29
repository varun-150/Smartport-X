# SmartPortX — apply additive, idempotent demonstration data to the running demo database.
# Safe to run repeatedly: the SQL never deletes or overwrites existing records.
# Credentials are taken from the postgres container's own environment and are never printed.

$ErrorActionPreference = 'Stop'
$container = 'smartportx-postgres'
$sqlPath = Join-Path $PSScriptRoot 'seed-demo-data.sql'

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'docker is required' }
$state = docker inspect --format '{{.State.Running}}' $container 2>$null
if ($state -ne 'true') { throw "container $container is not running" }

Get-Content -Raw -Path $sqlPath | docker exec -i $container sh -c 'psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -P pager=off -f -'
if ($LASTEXITCODE -ne 0) { throw 'seed SQL failed' }

$verify = @'
SELECT 'appointments' AS entity, count(*) FROM smartportx_gate.appointments
UNION ALL SELECT 'discharge_plans', count(*) FROM smartportx_vessel.discharge_plans
UNION ALL SELECT 'customs_status', count(*) FROM smartportx_integration.customs_status
UNION ALL SELECT 'notification_preferences', count(*) FROM smartportx_notification.notification_preferences
ORDER BY 1;
'@
$verify | docker exec -i $container sh -c 'psql -X -U "$POSTGRES_USER" -d "$POSTGRES_DB" -P pager=off -f -'
