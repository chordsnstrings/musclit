-- The first live sale (1 Dec 2026, $2) stored Stripe's fee in AED fils (134) instead of US cents (36): the account
-- settles in AED. The webhook now converts (feeInChargeCurrency); this corrects the one row recorded before the fix.
UPDATE "purchases" SET "fee_cents" = 36 WHERE "stripe_payment_intent_id" = 'pi_3Uhjx10rNBC3138P0owM0xQc' AND "fee_cents" = 134;
--> statement-breakpoint
UPDATE "credit_lots" SET "unit_fee_micros" = 360000 WHERE "purchase_id" IN (SELECT "id" FROM "purchases" WHERE "stripe_payment_intent_id" = 'pi_3Uhjx10rNBC3138P0owM0xQc');
