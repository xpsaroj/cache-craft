
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  LayoutGrid,
  MapPin,
  Tag,
  Ticket,
  UserRound,
} from "lucide-react";

import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { SeatRowsForm } from "@/components/organizer/seat-rows-form";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import {
  Button,
  buttonVariants,
} from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorState } from "@/components/ui/error-state";
import { PageLoading } from "@/components/ui/page-loading";
import { StatCard } from "@/components/ui/stat-card";

import { getErrorMessage } from "@/lib/api/client";
import {
  cancelEvent,
  deleteEvent,
  getEvent,
  getEventSeats,
  publishEvent,
  unpublishEvent,
} from "@/lib/api/events";
import { confirmBooking } from "@/lib/api/bookings";

import { useAuth } from "@/lib/auth/auth-provider";
import { useApiQuery } from "@/lib/hooks/use-api-query";
import { useToast } from "@/lib/toast/toast-provider";

import type {
  Event,
  EventSeatOverview,
} from "@/types/api";

import { cn } from "@/lib/utils/cn";
import {
  formatDateTime,
  formatDateTimeRange,
  formatNumber,
  formatPrice,
} from "@/lib/utils/format";

import {
  EVENT_STATUS_LABELS,
  eventStatusTone,
} from "@/lib/utils/status";

interface ManageEventData {
  event: Event;
  seats: EventSeatOverview[];
}

interface RowSummary {
  row: string;
  count: number;
  minPrice: number;
  maxPrice: number;
}

interface SeatRow {
  row: string;
  seats: EventSeatOverview[];
}

type ConfirmAction = "publish" | "unpublish" | "cancel" | "delete";

const confirmContent: Record<
  ConfirmAction,
  {
    title: string;
    description: string;
    confirmLabel: string;
    destructive: boolean;
  }
> = {
  publish: {
    title: "Publish this event?",
    description:
      "The event will appear in public discovery and customers can reserve seats during the booking window.",
    confirmLabel: "Publish event",
    destructive: false,
  },
  unpublish: {
    title: "Move this event back to draft?",
    description:
      "The event will disappear from public discovery. Events with existing bookings can't be unpublished.",
    confirmLabel: "Unpublish",
    destructive: false,
  },
  cancel: {
    title: "Cancel this event?",
    description:
      "The event will be marked as cancelled and tickets can no longer be booked. Events with existing bookings can't be cancelled.",
    confirmLabel: "Cancel event",
    destructive: true,
  },
  delete: {
    title: "Delete this event?",
    description:
      "This permanently removes the event and its seats. Events with existing bookings can't be deleted.",
    confirmLabel: "Delete event",
    destructive: true,
  },
};

const SEAT_STATUS_CONFIG = {
  AVAILABLE: {
    label: "Available",
    className:
      "border-emerald-300 bg-emerald-50 text-emerald-800",
    legendClassName: "bg-emerald-500",
  },
  RESERVED: {
    label: "Reserved",
    className: "border-blue-300 bg-blue-300 text-blue-800",
    legendClassName: "bg-blue-500",
  },
  PENDING: {
    label: "Pending",
    className: "border-orange-300 bg-orange-300 text-orange-800",
    legendClassName: "bg-orange-500",
  },
  BOOKED: {
    label: "Booked",
    className: "border-red-300 bg-red-300 text-red-800",
    legendClassName: "bg-red-500",
  },
} as const;

function groupSeats(seats: EventSeatOverview[]): SeatRow[] {
  const rows = new Map<string, EventSeatOverview[]>();

  for (const seat of seats) {
    const existing = rows.get(seat.row) ?? [];
    existing.push(seat);
    rows.set(seat.row, existing);
  }

  return Array.from(rows, ([row, seats]) => ({
    row,
    seats,
  })).sort((a, b) =>
    a.row.localeCompare(b.row, undefined, { numeric: true }),
  );
}

export function ManageEvent({ eventId }: { eventId: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();

  const [dialog, setDialog] = useState<ConfirmAction | null>(null);
  const [isActing, setIsActing] = useState(false);
  const [selectedSeatId, setSelectedSeatId] = useState<string | null>(null);
  const [isConfirmingBooking, setIsConfirmingBooking] = useState(false);

  const {
    data,
    error,
    isLoading,
    refresh,
  } = useApiQuery<ManageEventData>(
    `organizer-event:${eventId}`,
    async (signal) => {
      const [event, seats] = await Promise.all([
        getEvent(eventId, signal),
        getEventSeats(eventId, signal),
      ]);

      return { event, seats };
    },
    { enabled: Boolean(user) },
  );

  const event = data?.event ?? null;
  const seats = useMemo(() => data?.seats ?? [], [data]);

  const seatRows = useMemo(
    () => groupSeats(seats),
    [seats],
  );

  const selectedSeat =
    seats.find((seat) => seat.seatId === selectedSeatId) ?? null;

  const rowSummaries = useMemo<RowSummary[]>(() => {
    const rows = new Map<string, RowSummary>();

    for (const seat of seats) {
      const row = seat.row.trim().toUpperCase() || "—";
      const price = Number(seat.price);
      const current = rows.get(row);

      if (!current) {
        rows.set(row, {
          row,
          count: 1,
          minPrice: Number.isFinite(price) ? price : 0,
          maxPrice: Number.isFinite(price) ? price : 0,
        });
        continue;
      }

      current.count += 1;

      if (Number.isFinite(price)) {
        current.minPrice = Math.min(current.minPrice, price);
        current.maxPrice = Math.max(current.maxPrice, price);
      }
    }

    return [...rows.values()].sort((a, b) =>
      a.row.localeCompare(b.row, undefined, { numeric: true }),
    );
  }, [seats]);

  const priceRange = useMemo(() => {
    let min: number | null = null;
    let max: number | null = null;

    for (const seat of seats) {
      const price = Number(seat.price);

      if (!Number.isFinite(price)) {
        continue;
      }

      min = min === null ? price : Math.min(min, price);
      max = max === null ? price : Math.max(max, price);
    }

    if (min === null || max === null) {
      return "—";
    }

    return min === max
      ? formatPrice(min)
      : `${formatPrice(min)} – ${formatPrice(max)}`;
  }, [seats]);

  const handleConfirm = async () => {
    if (!event || !dialog) {
      return;
    }

    setIsActing(true);

    try {
      if (dialog === "publish") {
        await publishEvent(event.id);
        toast({ title: "Event published", variant: "success" });
      } else if (dialog === "unpublish") {
        await unpublishEvent(event.id);
        toast({ title: "Event moved to draft", variant: "success" });
      } else if (dialog === "cancel") {
        await cancelEvent(event.id);
        toast({ title: "Event cancelled", variant: "success" });
      } else {
        await deleteEvent(event.id);
        toast({ title: "Event deleted", variant: "success" });
        router.push("/organizer/events");
        return;
      }

      setDialog(null);
      refresh();
    } catch (actionError) {
      toast({
        title: "Couldn't update this event",
        description: getErrorMessage(actionError),
        variant: "error",
      });
      setDialog(null);
    } finally {
      setIsActing(false);
    }
  };

  const handleConfirmBooking = async () => {
    if (!selectedSeat?.booking || selectedSeat.status !== "PENDING") {
      return;
    }

    setIsConfirmingBooking(true);

    try {
      await confirmBooking(selectedSeat.booking.id);

      toast({
        title: "Booking confirmed",
        description: `Booking for seat ${selectedSeat.seatCode} has been confirmed.`,
        variant: "success",
      });

      await refresh();
    } catch (confirmError) {
      toast({
        title: "Couldn't confirm booking",
        description: getErrorMessage(confirmError),
        variant: "error",
      });

      refresh();
    } finally {
      setIsConfirmingBooking(false);
    }
  };

  if (isLoading) {
    return <PageLoading label="Loading event" />;
  }

  if (error || !event) {
    return (
      <PageContainer className="py-10">
        <Breadcrumbs
          items={[
            { label: "Organizer", href: "/organizer" },
            { label: "Events", href: "/organizer/events" },
            { label: "Event" },
          ]}
        />

        <ErrorState
          className="mt-8"
          title="Event not found"
          message={
            error?.message ?? "We couldn't load this event. Please try again."
          }
          onRetry={refresh}
        />
      </PageContainer>
    );
  }

  if (user?.id !== event.organizer.id) {
    return (
      <PageContainer className="py-10">
        <Breadcrumbs
          items={[
            { label: "Organizer", href: "/organizer" },
            { label: "Events", href: "/organizer/events" },
            { label: "Event" },
          ]}
        />

        <ErrorState
          className="mt-8"
          title="You can't manage this event"
          message="This event belongs to another organizer."
        />

        <div className="mt-4">
          <Link
            href="/organizer/events"
            className={buttonVariants("outline", "md")}
          >
            Back to your events
          </Link>
        </div>
      </PageContainer>
    );
  }

  const canEdit =
    event.status === "DRAFT" || event.status === "PUBLISHED";

  const canCancel =
    event.status === "DRAFT" || event.status === "PUBLISHED";

  const canDelete =
    event.status === "DRAFT" || event.status === "CANCELLED";

  const dialogDetails = dialog ? confirmContent[dialog] : null;

  return (
    <PageContainer className="py-10">
      <Breadcrumbs
        items={[
          { label: "Organizer", href: "/organizer" },
          { label: "Events", href: "/organizer/events" },
          { label: event.title },
        ]}
      />

      <PageHeader
        className="mt-6"
        eyebrow="Organizer"
        title={event.title}
        description={formatDateTimeRange(event.startsAt, event.endsAt)}
        actions={
          <>
            <Badge tone={eventStatusTone(event.status)} dot>
              {EVENT_STATUS_LABELS[event.status]}
            </Badge>

            {canEdit ? (
              <Link
                href={`/organizer/events/${event.id}/edit`}
                className={buttonVariants("outline", "md")}
              >
                Edit
              </Link>
            ) : null}

            {event.status !== "DRAFT" ? (
              <Link
                href={`/events/${event.id}`}
                className={buttonVariants("ghost", "md")}
              >
                View public page
              </Link>
            ) : null}

            {event.status === "DRAFT" ? (
              <Button onClick={() => setDialog("publish")}>
                Publish
              </Button>
            ) : null}

            {event.status === "PUBLISHED" ? (
              <Button
                variant="outline"
                onClick={() => setDialog("unpublish")}
              >
                Unpublish
              </Button>
            ) : null}
          </>
        }
      />

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <StatCard
          icon={Ticket}
          label="Seats"
          value={formatNumber(seats.length)}
          helper="Total seats in the seating chart."
        />

        <StatCard
          icon={LayoutGrid}
          label="Rows"
          value={formatNumber(rowSummaries.length)}
          helper="Distinct seat rows."
        />

        <StatCard
          icon={Tag}
          label="Price range"
          value={priceRange}
          helper="Seat prices for this event."
        />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="space-y-6">
          {/* Event details */}
          <section className="rounded-xl border border-line bg-surface p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-ink">
                  Event details
                </h2>
                <p className="mt-1 text-sm leading-6 text-ink-muted">
                  The schedule and venue customers will see.
                </p>
              </div>

              <Badge tone={eventStatusTone(event.status)}>
                {EVENT_STATUS_LABELS[event.status]}
              </Badge>
            </div>

            <dl className="mt-5 space-y-4">
              <div>
                <dt className="flex items-center gap-2 text-sm font-medium text-ink">
                  <CalendarDays className="size-4 text-ink-muted" aria-hidden />
                  Date and time
                </dt>
                <dd className="mt-1 pl-6 text-sm leading-6 text-ink-muted">
                  {formatDateTimeRange(event.startsAt, event.endsAt)}
                </dd>
              </div>

              <div>
                <dt className="flex items-center gap-2 text-sm font-medium text-ink">
                  <CalendarDays className="size-4 text-ink-muted" aria-hidden />
                  Booking window
                </dt>
                <dd className="mt-1 pl-6 text-sm leading-6 text-ink-muted">
                  {formatDateTime(event.bookingOpensAt)} –{" "}
                  {formatDateTime(event.bookingClosesAt)}
                </dd>
              </div>

              <div>
                <dt className="flex items-center gap-2 text-sm font-medium text-ink">
                  <MapPin className="size-4 text-ink-muted" aria-hidden />
                  Venue
                </dt>
                <dd className="mt-1 space-y-0.5 pl-6 text-sm leading-6 text-ink-muted">
                  <p className="font-medium text-ink-soft">
                    {event.venue.name}
                  </p>
                  <p>{event.venue.address}</p>
                  <p>
                    {event.venue.city}, {event.venue.country}
                  </p>
                </dd>
              </div>

              <div>
                <dt className="flex items-center gap-2 text-sm font-medium text-ink">
                  <UserRound className="size-4 text-ink-muted" aria-hidden />
                  Organizer
                </dt>
                <dd className="mt-1 pl-6 text-sm leading-6 text-ink-muted">
                  {event.organizer.name}
                </dd>
              </div>
            </dl>

            <div className="mt-5 border-t border-line pt-4">
              <p className="text-sm leading-7 whitespace-pre-line text-ink-muted">
                {event.description ?? "No description has been added yet."}
              </p>
            </div>
          </section>

          {/* Seating chart */}
          <section className="overflow-hidden rounded-xl border border-line bg-surface">
            <div className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-ink">
                  Seating and bookings
                </h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Select a seat to view its reservation or booking details.
                </p>
              </div>

              <span className="shrink-0 text-sm text-ink-muted">
                {formatNumber(seats.length)} seats
              </span>
            </div>

            <div className="space-y-6 p-5 sm:p-6">
              {seats.length === 0 ? (
                <Alert
                  variant={event.status === "DRAFT" ? "info" : "warning"}
                  title="No seats yet"
                >
                  {event.status === "DRAFT"
                    ? "Add your first rows below. Each row is numbered from 1."
                    : "This event has no seating yet and can't take bookings until seats are added."}
                </Alert>
              ) : (
                <>
                  {/* Legend */}
                  <div className="flex flex-wrap gap-x-5 gap-y-3">
                    {(
                      Object.entries(SEAT_STATUS_CONFIG) as [
                        keyof typeof SEAT_STATUS_CONFIG,
                        (typeof SEAT_STATUS_CONFIG)[keyof typeof SEAT_STATUS_CONFIG],
                      ][]
                    ).map(([status, config]) => (
                      <div
                        key={status}
                        className="flex items-center gap-2 text-xs text-ink-muted"
                      >
                        <span
                          className={cn(
                            "size-3 rounded-sm",
                            config.legendClassName,
                          )}
                        />
                        {config.label}
                      </div>
                    ))}
                  </div>

                  {/* Stage */}
                  <div className="mx-auto max-w-xl">
                    <div className="rounded-t-[50%] border-t-4 border-line-strong pt-3 text-center">
                      <span className="text-xs font-semibold tracking-[0.25em] text-ink-subtle uppercase">
                        Stage / Screen
                      </span>
                    </div>
                  </div>

                  {/* Seat map */}
                  <div className="overflow-x-auto pb-2">
                    <div className="mx-auto w-fit min-w-full space-y-3">
                      {seatRows.map((row) => (
                        <div
                          key={row.row}
                          className="flex items-center justify-center gap-3"
                        >
                          <span className="w-7 shrink-0 text-center text-xs font-semibold text-ink-subtle">
                            {row.row}
                          </span>

                          <div className="flex flex-wrap justify-center gap-2">
                            {row.seats.map((seat) => {
                              const config = SEAT_STATUS_CONFIG[seat.status];
                              const isSelected =
                                seat.seatId === selectedSeatId;

                              return (
                                <button
                                  key={seat.seatId}
                                  type="button"
                                  aria-pressed={isSelected}
                                  aria-label={`Seat ${seat.seatCode}: ${config.label}, ${formatPrice(seat.price)}`}
                                  title={`${seat.seatCode} · ${config.label} · ${formatPrice(seat.price)}`}
                                  onClick={() =>
                                    setSelectedSeatId(seat.seatId)
                                  }
                                  className={cn(
                                    "flex size-9 shrink-0 items-center justify-center rounded-md border text-xs font-semibold transition-all",
                                    config.className,
                                    "cursor-pointer hover:-translate-y-0.5 hover:shadow-sm",
                                    isSelected &&
                                      "border-ink bg-ink text-ink-inverse ring-2 ring-ink ring-offset-2",
                                  )}
                                >
                                  {seat.number}
                                </button>
                              );
                            })}
                          </div>

                          <span className="w-7 shrink-0 text-center text-xs font-semibold text-ink-subtle">
                            {row.row}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <p className="text-center text-xs text-ink-subtle">
                    Select any seat to inspect its current status.
                  </p>

                  {/* Selected seat details */}
                  {selectedSeat ? (
                    <div className="rounded-xl border border-line bg-surface-subtle p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-medium text-ink-muted">
                            Selected seat
                          </p>
                          <h3 className="mt-1 text-lg font-semibold text-ink">
                            {selectedSeat.seatCode}
                          </h3>
                        </div>

                        <Badge
                          tone={
                            selectedSeat.status === "AVAILABLE"
                              ? "success"
                              : selectedSeat.status === "RESERVED"
                                ? "info"
                                : selectedSeat.status === "PENDING"
                                  ? "warning"
                                  : "danger"
                          }
                        >
                          {SEAT_STATUS_CONFIG[selectedSeat.status].label}
                        </Badge>
                      </div>

                      <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                        <div>
                          <p className="text-xs text-ink-muted">Row</p>
                          <p className="mt-1 font-medium text-ink">
                            {selectedSeat.row}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-ink-muted">Seat number</p>
                          <p className="mt-1 font-medium text-ink">
                            {selectedSeat.number}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-ink-muted">Price</p>
                          <p className="mt-1 font-medium text-ink">
                            {formatPrice(selectedSeat.price)}
                          </p>
                        </div>
                      </div>

                      {selectedSeat.status === "RESERVED" &&
                      selectedSeat.reservation ? (
                        <div className="mt-4 border-t border-line pt-4">
                          <h4 className="text-sm font-semibold text-ink">
                            Active reservation
                          </h4>

                          <dl className="mt-3 space-y-2 text-sm">
                            <div className="flex justify-between gap-3">
                              <dt className="text-ink-muted">
                                Customer ID
                              </dt>
                              <dd className="break-all text-right font-medium text-ink">
                                {selectedSeat.reservation.userId}
                              </dd>
                            </div>

                            <div className="flex justify-between gap-3">
                              <dt className="text-ink-muted">
                                Expires at
                              </dt>
                              <dd className="text-right font-medium text-ink">
                                {formatDateTime(
                                  selectedSeat.reservation.expiresAt,
                                )}
                              </dd>
                            </div>
                          </dl>

                          <p className="mt-3 text-xs leading-5 text-ink-muted">
                            This seat is temporarily held and has not yet been
                            converted into a booking.
                          </p>
                        </div>
                      ) : null}

                      {selectedSeat.booking ? (
                        <div className="mt-4 border-t border-line pt-4">
                          <h4 className="text-sm font-semibold text-ink">
                            Booking details
                          </h4>

                          <dl className="mt-3 space-y-2 text-sm">
                            <div className="flex justify-between gap-3">
                              <dt className="text-ink-muted">
                                Booking ID
                              </dt>
                              <dd className="break-all text-right font-medium text-ink">
                                {selectedSeat.booking.id}
                              </dd>
                            </div>

                            <div className="flex justify-between gap-3">
                              <dt className="text-ink-muted">
                                Customer ID
                              </dt>
                              <dd className="break-all text-right font-medium text-ink">
                                {selectedSeat.booking.userId}
                              </dd>
                            </div>

                            <div className="flex justify-between gap-3">
                              <dt className="text-ink-muted">
                                Status
                              </dt>
                              <dd className="font-medium text-ink">
                                {selectedSeat.booking.status}
                              </dd>
                            </div>
                          </dl>

                          {selectedSeat.booking.status === "PENDING" ? (
                            <div className="mt-4">
                              <Button
                                className="w-full"
                                onClick={handleConfirmBooking}
                                isLoading={isConfirmingBooking}
                                disabled={isConfirmingBooking}
                              >
                                Confirm booking
                              </Button>

                              <p className="mt-2 text-xs leading-5 text-ink-muted">
                                Confirming changes the booking status to
                                confirmed. The seat will remain booked.
                              </p>
                            </div>
                          ) : selectedSeat.booking.status === "CONFIRMED" ? (
                            <p className="mt-3 text-xs leading-5 text-emerald-700">
                              This booking has already been confirmed.
                            </p>
                          ) : null}
                        </div>
                      ) : null}

                      {selectedSeat.status === "AVAILABLE" ? (
                        <p className="mt-4 border-t border-line pt-4 text-sm text-ink-muted">
                          This seat is currently available and has no active
                          reservation or booking.
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </>
              )}

              {/* Add seats */}
              {event.status === "DRAFT" ? (
                <div className="border-t border-line pt-6">
                  <h3 className="text-sm font-semibold text-ink">
                    Add seats
                  </h3>

                  <p className="mt-1 text-xs leading-5 text-ink-muted">
                    New rows are added to the existing chart. This API doesn't
                    support editing or removing seats after they're created.
                  </p>

                  <div className="mt-4">
                    <SeatRowsForm
                      eventId={event.id}
                      existingRows={rowSummaries.map((row) => row.row)}
                      onAdded={refresh}
                    />
                  </div>
                </div>
              ) : (
                <p className="border-t border-line pt-5 text-xs leading-5 text-ink-subtle">
                  Seats can only be added while the event is a draft.
                </p>
              )}
            </div>
          </section>
        </div>

        {/* Sidebar */}
        <aside className="space-y-4 lg:sticky lg:top-24">
          <div className="rounded-xl border border-line bg-surface p-5">
            <h2 className="text-sm font-semibold text-ink">
              Event actions
            </h2>

            <div className="mt-3 space-y-2">
              {canEdit ? (
                <Link
                  href={`/organizer/events/${event.id}/edit`}
                  className={buttonVariants("outline", "md", "w-full")}
                >
                  Edit details
                </Link>
              ) : null}

              {event.status !== "DRAFT" ? (
                <Link
                  href={`/events/${event.id}`}
                  className={buttonVariants("outline", "md", "w-full")}
                >
                  View public page
                </Link>
              ) : null}

              {event.status === "DRAFT" ? (
                <Button
                  className="w-full"
                  onClick={() => setDialog("publish")}
                >
                  Publish event
                </Button>
              ) : null}

              {event.status === "PUBLISHED" ? (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => setDialog("unpublish")}
                >
                  Unpublish
                </Button>
              ) : null}
            </div>
          </div>

          <div className="rounded-xl border border-line bg-surface p-5">
            <h2 className="text-sm font-semibold text-danger">
              Danger zone
            </h2>

            {canCancel || canDelete ? (
              <div className="mt-3 space-y-4">
                {canCancel ? (
                  <div>
                    <p className="text-sm leading-6 text-ink-muted">
                      Cancel this event to stop bookings. Events with bookings
                      can't be cancelled.
                    </p>

                    <Button
                      variant="destructive"
                      size="sm"
                      className="mt-2"
                      onClick={() => setDialog("cancel")}
                    >
                      Cancel event
                    </Button>
                  </div>
                ) : null}

                {canDelete ? (
                  <div className="border-t border-line pt-4">
                    <p className="text-sm leading-6 text-ink-muted">
                      Delete the event permanently. Drafts and cancelled
                      events can be removed.
                    </p>

                    <Button
                      variant="destructive"
                      size="sm"
                      className="mt-2"
                      onClick={() => setDialog("delete")}
                    >
                      Delete event
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="mt-2 text-sm leading-6 text-ink-muted">
                No destructive actions are available for this event status.
              </p>
            )}
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={Boolean(dialog) && Boolean(dialogDetails)}
        title={dialogDetails?.title ?? "Confirm action"}
        description={dialogDetails?.description}
        confirmLabel={dialogDetails?.confirmLabel}
        destructive={dialogDetails?.destructive}
        isConfirming={isActing}
        onConfirm={handleConfirm}
        onClose={() => {
          if (!isActing) {
            setDialog(null);
          }
        }}
      />
    </PageContainer>
  );
}
