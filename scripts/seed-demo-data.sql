-- SmartPortX — repeatable, additive demonstration data.
--
-- SAFETY: this script NEVER deletes, truncates or overwrites existing rows.
-- Every INSERT uses a fixed identifier and ON CONFLICT DO NOTHING, so re-running
-- it is idempotent and user-created records are left untouched.
-- Apply with: scripts/seed-demo-data.ps1 (runs inside the live postgres container).

BEGIN;

-- ---------------------------------------------------------------------------
-- Gate: fresh quota windows and demonstrable appointments / transactions.
-- ---------------------------------------------------------------------------
INSERT INTO smartportx_gate.appointment_quotas
    (id, time_window_start, time_window_end, max_appointments, current_bookings,
     appointment_type, gate_lane, dynamic_adjustment, created_at, updated_at)
VALUES
    ('00000000-0000-4000-8000-000000000001',
     date_trunc('hour', now()) + interval '1 hour',
     date_trunc('hour', now()) + interval '2 hours',
     25, 0, 'PICKUP', 'ALL', FALSE, NOW(), NOW()),
    ('00000000-0000-4000-8000-000000000002',
     date_trunc('hour', now()) + interval '2 hours',
     date_trunc('hour', now()) + interval '3 hours',
     25, 0, 'DROP_OFF', 'ALL', FALSE, NOW(), NOW())
ON CONFLICT DO NOTHING;

INSERT INTO smartportx_gate.appointments
    (id, confirmation_number, trucking_company, truck_license_plate, driver_name,
     driver_license, appointment_type, container_number, preferred_time_slot,
     duration_minutes, status, yard_location, gate_lane, notes, created_at, updated_at)
VALUES
    ('00000000-0000-4000-8000-000000000011', 'APT-DEMO-0001', 'Northline Logistics',
     'TRK-201', 'A. Rahman', 'DL-10021', 'PICKUP', 'TSTU2565133',
     date_trunc('hour', now()) + interval '1 hour' + interval '15 minutes',
     30, 'CONFIRMED', 'B01-01-01-01', 'G1', 'Demo: outbound pickup', NOW(), NOW()),
    ('00000000-0000-4000-8000-000000000012', 'APT-DEMO-0002', 'Coastal Freight',
     'TRK-202', 'M. Silva', 'DL-10022', 'DROP_OFF', 'TSTU2565128',
     date_trunc('hour', now()) + interval '2 hours' + interval '10 minutes',
     30, 'PENDING', 'B01-01-02-01', 'G2', 'Demo: inbound drop-off', NOW(), NOW()),
    ('00000000-0000-4000-8000-000000000013', 'APT-DEMO-0003', 'Harbour Haulage',
     'TRK-203', 'J. Okafor', 'DL-10023', 'BOTH', 'TSTU2565112',
     date_trunc('hour', now()) + interval '2 hours' + interval '40 minutes',
     45, 'CHECKED_IN', 'B01-01-03-01', 'G1', 'Demo: dual transaction', NOW(), NOW())
ON CONFLICT DO NOTHING;

INSERT INTO smartportx_gate.gate_transactions
    (id, appointment_id, gate_type, truck_license_plate, driver_name, driver_license,
     container_number, seal_number, documents, check_in_time, check_out_time,
     yard_location, gate_lane, eir_number, status, created_at)
VALUES
    ('00000000-0000-4000-8000-000000000021',
     '00000000-0000-4000-8000-000000000013', 'INBOUND', 'TRK-203', 'J. Okafor',
     'DL-10023', 'TSTU2565112', 'SL-99120', '{"invoice":true,"customs":true}'::jsonb,
     NOW() - interval '20 minutes', NULL, 'B01-01-03-01', 'G1', 'EIR-DEMO-0021',
     'CHECKED_IN', NOW())
ON CONFLICT DO NOTHING;

INSERT INTO smartportx_gate.queue_status
    (id, snapshot_time, waiting_trucks, pickup_count, dropoff_count,
     avg_wait_time_minutes, estimated_clearance)
VALUES
    ('00000000-0000-4000-8000-000000000031', NOW(), 3, 1, 2, 7.5,
     NOW() + interval '25 minutes')
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------------
-- Vessel: one discharge plan with containers, linked to the existing demo vessel.
-- ---------------------------------------------------------------------------
INSERT INTO smartportx_vessel.discharge_plans
    (id, vessel_id, schedule_id, voyage_number, status, created_at, updated_at)
VALUES
    ('00000000-0000-4000-8000-000000000041',
     '22222222-2222-2222-2222-222222222222',
     'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'V-2025-104', 'PLANNED', NOW(), NOW())
ON CONFLICT DO NOTHING;

INSERT INTO smartportx_vessel.discharge_containers
    (id, discharge_plan_id, container_number, container_type, weight_kg,
     dangerous_goods, reefer, vessel_position, yard_target, priority, status,
     operator, created_at, updated_at)
VALUES
    ('00000000-0000-4000-8000-000000000042', '00000000-0000-4000-8000-000000000041',
     'TSTU2565133', '40HC', 22400, FALSE, FALSE, 'BAY04-32', 'B01-01-01-01',
     'HIGH', 'PLANNED', 'demo-operator', NOW(), NOW()),
    ('00000000-0000-4000-8000-000000000043', '00000000-0000-4000-8000-000000000041',
     'TSTU2565128', '40HC', 21850, FALSE, TRUE, 'BAY05-14', 'B01-01-02-01',
     'NORMAL', 'PLANNED', 'demo-operator', NOW(), NOW()),
    ('00000000-0000-4000-8000-000000000044', '00000000-0000-4000-8000-000000000041',
     'TSTU2565112', '40HC', 23100, FALSE, FALSE, 'BAY06-08', 'B01-01-03-01',
     'NORMAL', 'PLANNED', 'demo-operator', NOW(), NOW())
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------------
-- Integration: customs decisions for existing containers + one EDIFACT sample.
-- ---------------------------------------------------------------------------
INSERT INTO smartportx_integration.customs_status
    (id, container_number, status, reason, cleared_by, cleared_at, hold_until,
     reviewed_by, declaration_number, duty_status, created_at, updated_at)
VALUES
    ('00000000-0000-4000-8000-000000000051', 'TSTU2565133', 'CLEARED', NULL,
     'demo-customs', NOW() - interval '1 hour', NULL, 'demo-reviewer',
     'DEC-DEMO-0001', 'PAID', NOW(), NOW()),
    ('00000000-0000-4000-8000-000000000052', 'TSTU2565128', 'HELD',
     'Documentation pending verification', NULL, NULL,
     NOW() + interval '1 day', 'demo-reviewer', 'DEC-DEMO-0002', 'PENDING', NOW(), NOW()),
    ('00000000-0000-4000-8000-000000000053', 'TSTU2565112', 'PENDING', NULL,
     NULL, NULL, NULL, NULL, NULL, NULL, NOW(), NOW())
ON CONFLICT DO NOTHING;

INSERT INTO smartportx_integration.edifact_messages
    (id, message_type, raw_message, parsed_data, sender, receiver, direction,
     interchange_ref, message_ref, correlation_id, status, received_at,
     processed_at, created_at, updated_at)
VALUES
    ('00000000-0000-4000-8000-000000000061', 'COPRAR',
     'UNB+UNOA:2+SENDER+RECEIVER+260101:0900+DEMO0001''UNH+DEMO0001+COPARN:D:95B:UN''BGM+120+DEMO0001+9''UNT+3+DEMO0001''UNZ+1+DEMO0001',
     '{"messageType":"COPARN","containers":[]}'::jsonb,
     'DEMO_SENDER', 'DEMO_RECEIVER', 'INBOUND', 'DEMO0001', 'DEMO0001',
     '00000000-0000-4000-8000-000000000061', 'PROCESSED', NOW(), NOW(), NOW(), NOW())
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------------
-- Notification: persisted delivery preferences for the existing demo admin.
-- ---------------------------------------------------------------------------
INSERT INTO smartportx_notification.notification_preferences
    (id, user_id, email_enabled, email_address, sms_enabled, websocket_enabled,
     push_enabled, categories, quiet_hours, digest_enabled, digest_frequency,
     created_at, updated_at)
SELECT '00000000-0000-4000-8000-000000000071', u.id, TRUE, 'admin.demo@smartportx.local',
       FALSE, TRUE, TRUE,
       '{"YARD_UPDATE":true,"GATE_EVENT":true,"VESSEL_UPDATE":true,"CONTAINER_EVENT":true,"APPOINTMENT":true,"ALERT":true,"CUSTOMS":true,"IOT":true}'::jsonb,
       '{"enabled":false,"start":"22:00","end":"06:00","timezone":"UTC"}'::jsonb,
       FALSE, 'DAILY', NOW(), NOW()
FROM smartportx_identity.users u
WHERE u.username = 'admin'
ON CONFLICT DO NOTHING;

COMMIT;
