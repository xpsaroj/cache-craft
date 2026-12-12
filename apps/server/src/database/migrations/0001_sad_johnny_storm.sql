ALTER TABLE "booking_items" DROP CONSTRAINT "booking_items_seat_unique";--> statement-breakpoint
CREATE INDEX "booking_items_seat_idx" ON "booking_items" USING btree ("seat_id");