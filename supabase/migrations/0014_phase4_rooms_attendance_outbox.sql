-- 0014: Phase 4 interview rooms, attendance events, and outbox dedupe

CREATE TABLE interview_rooms (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id uuid NOT NULL UNIQUE REFERENCES bookings (id) ON DELETE CASCADE,
    provider text NOT NULL DEFAULT 'stub',
    room_name text NOT NULL UNIQUE,
    room_url text NOT NULL,
    expires_at timestamptz NOT NULL,
    recording_enabled boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT interview_rooms_recording_off CHECK (recording_enabled = false)
);

CREATE INDEX interview_rooms_expires_idx ON interview_rooms (expires_at);

CREATE TRIGGER interview_rooms_set_updated_at
BEFORE UPDATE ON interview_rooms
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE attendance_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider text NOT NULL DEFAULT 'daily',
    provider_event_id text NOT NULL UNIQUE,
    event_type text NOT NULL,
    booking_id uuid REFERENCES bookings (id) ON DELETE SET NULL,
    user_id uuid REFERENCES profiles (id) ON DELETE SET NULL,
    room_name text,
    occurred_at timestamptz,
    payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX attendance_events_booking_idx ON attendance_events (booking_id, created_at DESC);
CREATE INDEX attendance_events_type_idx ON attendance_events (event_type, created_at DESC);

ALTER TABLE outbox ADD COLUMN dedupe_key text;
CREATE UNIQUE INDEX outbox_dedupe_key_uidx ON outbox (dedupe_key) WHERE dedupe_key IS NOT NULL;

ALTER TABLE interview_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_events ENABLE ROW LEVEL SECURITY;
