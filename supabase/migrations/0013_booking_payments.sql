-- 0013: booking-funded payments.
--
-- Phase 3 turns an order into the funding source for a specific booking, so the
-- order has to remember which booking it pays for. Without that link a captured
-- payment has nowhere to go, and "no orphan paid order" cannot be checked.
ALTER TABLE orders
ADD COLUMN booking_id uuid REFERENCES bookings (id) ON DELETE SET NULL;

-- The payment id is what a refund webhook carries; without it a refund cannot be
-- matched back to the order it reverses.
ALTER TABLE orders
ADD COLUMN razorpay_payment_id text;

CREATE UNIQUE INDEX orders_razorpay_payment_uidx
ON orders (razorpay_payment_id)
WHERE razorpay_payment_id IS NOT NULL;

CREATE INDEX orders_booking_idx ON orders (booking_id);

-- A paid order mints exactly one entitlement. The unique index on
-- (source, source_ref_id) in 0006 already guarantees that; this index guarantees
-- the mirror invariant: one booking never consumes two entitlements.
CREATE UNIQUE INDEX entitlements_consumed_booking_uidx
ON entitlements (consumed_booking_id)
WHERE consumed_booking_id IS NOT NULL;

-- Why a booking stopped being active. Cancellation and hold expiry are different
-- events with the same terminal status, and support needs to tell them apart.
ALTER TABLE bookings
ADD COLUMN cancel_reason text;

-- The reaper scans for holds that have passed their deadline.
CREATE INDEX bookings_hold_expiry_idx
ON bookings (hold_expires_at)
WHERE status = 'pending_payment';

CREATE INDEX orders_status_idx ON orders (status, created_at DESC);
