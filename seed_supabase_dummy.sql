-- Supabase/Postgres Dummy Database Seed Data

-- 1. Truncate existing tables to avoid duplicates (optional, use cautiously in production)
-- truncate table leave_requests cascade;
-- truncate table attendance_logs cascade;
-- truncate table employees cascade;

-- 2. Insert Branches (Assuming ID values)
-- Let's make sure we insert branches first since employees/devices link to them
CREATE TABLE IF NOT EXISTS branches (
  id uuid DEFAULT uuid_generate_v4() PRIMARY KEY,
  name text NOT NULL,
  location text,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS devices (
  id uuid DEFAULT uuid_generate_v4() PRIMARY KEY,
  sn text UNIQUE NOT NULL,
  name text NOT NULL,
  branch_id uuid REFERENCES branches(id),
  status text DEFAULT 'online',
  last_seen timestamp with time zone,
  created_at timestamp with time zone DEFAULT now()
);

-- Check and create holiday tables if needed
CREATE TABLE IF NOT EXISTS holidays (
  id uuid DEFAULT uuid_generate_v4() PRIMARY KEY,
  name text NOT NULL,
  date date NOT NULL,
  is_recurring boolean DEFAULT false,
  created_at timestamp with time zone DEFAULT now()
);

-- Insert Branches and capture IDs using CTEs or default UUIDs
INSERT INTO branches (id, name, location) VALUES 
('1223e1e3-eb6b-46dd-a297-e5fe96e75993', 'Peelamadu Branch', '11A, STV Nagar, Peelamedu, Nava India, Coimbatore'),
('1adc4486-7ec8-46b6-9b02-fc07c0448f89', 'Gandhipuram Branch', 'No.655 F Shri Paaththaa avenue 1st floor, Gandhipuram, Coimbatore')
ON CONFLICT (id) DO NOTHING;

-- Insert Devices
INSERT INTO devices (id, sn, name, branch_id, status, last_seen) VALUES
('d8178f31-034d-4df7-81e5-da61380c0c36', 'NFZ8253801012', 'Peelamedu Terminal', '1223e1e3-eb6b-46dd-a297-e5fe96e75993', 'online', now()),
('8594052f-d9ce-4e87-8e30-701c79cb8e39', 'A250900779', 'Gandhipuram Terminal', '1adc4486-7ec8-46b6-9b02-fc07c0448f89', 'online', now())
ON CONFLICT (sn) DO NOTHING;

-- Insert Employees
INSERT INTO employees (id, name, email, employee_code, role, department, device_user_id, branch_id, leave_balance) VALUES
('bfaf6ea9-4dfe-448f-9093-159c6bd6b766', 'Bipin Chandru B', 'bbipinchandru@gmail.com', 'ADM001', 'admin', 'IT', 3, '1adc4486-7ec8-46b6-9b02-fc07c0448f89', 12),
('0dcacdb8-4af1-416e-8aeb-639ea8355876', 'Aravindh S', 'aravindh@lasak.in', 'EMP001', 'employee', 'Mechanical', 1, '1adc4486-7ec8-46b6-9b02-fc07c0448f89', 12),
('315a5693-7c44-47c8-8c5f-ddd37571b56e', 'Kishor Bala G', 'kishor@lasak.in', 'EMP002', 'admin', 'IT', 8, '1223e1e3-eb6b-46dd-a297-e5fe96e75993', 12),
('0bb703d0-fafb-445a-a28c-3e37c48aca53', 'Pragadeesh S', 'pragadeesh@lasak.in', 'EMP003', 'branch_admin', 'IT', 4, '1223e1e3-eb6b-46dd-a297-e5fe96e75993', 12),
('a5c4b848-11c4-4dcd-abe1-b67095412349', 'Rithanya T', 'rithanya@lasak.in', 'EMP004', 'employee', 'Sales', 5, '1adc4486-7ec8-46b6-9b02-fc07c0448f89', 12),
('42b5ba3d-9f2e-4fd0-a729-596d020295bf', 'Harshitha N', 'harshitha@lasak.in', 'EMP005', 'employee', 'IT', 6, '1223e1e3-eb6b-46dd-a297-e5fe96e75993', 12),
('bfaf6ea9-4dfe-448f-9093-159c6bd6b767', 'Jacquillin S', 'jacquillin@lasak.in', 'EMP006', 'employee', 'IT', 7, '1223e1e3-eb6b-46dd-a297-e5fe96e75993', 12),
('0dcacdb8-4af1-416e-8aeb-639ea8355877', 'Sam Abishek S', 'sam@lasak.in', 'EMP007', 'employee', 'Sales', 2, '1adc4486-7ec8-46b6-9b02-fc07c0448f89', 12)
ON CONFLICT (email) DO NOTHING;

-- Insert Holidays
INSERT INTO holidays (name, date, is_recurring) VALUES
('New Year''s Day', '2026-01-01', true),
('Republic Day', '2026-01-26', true),
('Independence Day', '2026-08-15', true)
ON CONFLICT DO NOTHING;

-- Insert Attendance Logs
INSERT INTO attendance_logs (device_user_id, timestamp, punch_type, verify_mode, device_sn, branch_id) VALUES
-- Yesterday logs
(1, CURRENT_DATE - INTERVAL '1 day' + TIME '10:05:00', 'check_in', 1, 'A250900779', '1adc4486-7ec8-46b6-9b02-fc07c0448f89'),
(1, CURRENT_DATE - INTERVAL '1 day' + TIME '18:02:00', 'check_out', 1, 'A250900779', '1adc4486-7ec8-46b6-9b02-fc07c0448f89'),
(8, CURRENT_DATE - INTERVAL '1 day' + TIME '09:58:00', 'check_in', 1, 'NFZ8253801012', '1223e1e3-eb6b-46dd-a297-e5fe96e75993'),
(8, CURRENT_DATE - INTERVAL '1 day' + TIME '17:15:00', 'check_out', 1, 'NFZ8253801012', '1223e1e3-eb6b-46dd-a297-e5fe96e75993'),
-- Today logs
(1, CURRENT_DATE + TIME '09:59:00', 'check_in', 1, 'A250900779', '1adc4486-7ec8-46b6-9b02-fc07c0448f89'),
(8, CURRENT_DATE + TIME '10:02:00', 'check_in', 1, 'NFZ8253801012', '1223e1e3-eb6b-46dd-a297-e5fe96e75993')
ON CONFLICT DO NOTHING;

-- Insert Leave Requests
INSERT INTO leave_requests (employee_id, leave_type, from_date, to_date, reason, status) VALUES
('0dcacdb8-4af1-416e-8aeb-639ea8355876', 'Casual Leave', CURRENT_DATE, CURRENT_DATE, 'Personal work', 'pending')
ON CONFLICT DO NOTHING;
