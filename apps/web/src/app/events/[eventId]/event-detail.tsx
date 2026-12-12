"use client";

import { useMemo, useState } from "react";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import {
    CalendarDays,
    Clock,
    EyeOff,
    MapPin,
    UserRound,
} from "lucide-react";

import { PageContainer } from "@/components/layout/page-container";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import {
    Button,
    buttonVariants,
} from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";

import { getEvent, getEventSeats } from "@/lib/api/events";
import { createReservation } from "@/lib/api/reservations";
import { ApiError, getErrorMessage } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/auth-provider";
import { useApiQuery } from "@/lib/hooks/use-api-query";
import { useNow } from "@/lib/hooks/use-now";
import { useToast } from "@/lib/toast/toast-provider";

import type {
    Event,
    EventSeatOverview,
} from "@/types/api";

import { cn } from "@/lib/utils/cn";
import { getBookingAvailability } from "@/lib/utils/event-availability";

import {
    formatDateTime,
    formatDateTimeRange,
    formatDay,
    formatMonth,
    formatPrice,
    formatWeekday,
} from "@/lib/utils/format";

import {
    EVENT_STATUS_LABELS,
    eventStatusTone,
} from "@/lib/utils/status";

import { saveReservationDetail } from "@/lib/utils/reservation-details";

interface EventDetailData {
    event: Event;
    seats: EventSeatOverview[];
}

interface SeatRow {
    row: string;
    seats: EventSeatOverview[];
}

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
    }));
}

const SEAT_STATUS_CONFIG = {
    AVAILABLE: {
        label: "Available",
        className:
            "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100",
        legendClassName: "bg-emerald-500",
    },
    RESERVED: {
        label: "Reserved",
        className:
            "border-blue-300 bg-blue-50 text-blue-800",
        legendClassName: "bg-blue-500",
    },
    PENDING: {
        label: "Pending",
        className:
            "border-orange-300 bg-orange-50 text-orange-800",
        legendClassName: "bg-orange-500",
    },
    BOOKED: {
        label: "Booked",
        className:
            "border-red-300 bg-red-50 text-red-800",
        legendClassName: "bg-red-500",
    },
} as const;

export function EventDetail({ eventId }: { eventId: string }) {
    const pathname = usePathname();
    const router = useRouter();

    const { status: authStatus, user } = useAuth();
    const { toast } = useToast();
    const now = useNow();

    const [selectedSeatId, setSelectedSeatId] = useState<string | null>(null);
    const [isReserving, setIsReserving] = useState(false);

    const {
        data,
        error,
        isLoading,
        isRefreshing,
        refresh,
    } = useApiQuery<EventDetailData>(
        `event:${eventId}:${user?.id ?? "guest"}`,
        async (signal) => {
            const event = await getEvent(eventId, signal);

            const seats = user
                ? await getEventSeats(eventId, signal)
                : [];

            return {
                event,
                seats,
            };
        },
    );

    const event = data?.event ?? null;
    const seats = useMemo(() => data?.seats ?? [], [data]);

    const seatRows = useMemo(
        () => groupSeats(seats),
        [seats],
    );

    const selectedSeat = seats.find(
        (seat) => seat.seatId === selectedSeatId,
    ) ?? null;

    const availability = event
        ? getBookingAvailability(event, now)
        : null;

    const isOwner =
        Boolean(event && user) &&
        user?.role === "ORGANIZER" &&
        user.id === event?.organizer.id;

    const loginHref = `/login?next=${encodeURIComponent(pathname)}`;

    const canSelectSeats =
        Boolean(user) &&
        Boolean(availability?.canBook) &&
        !isOwner;

    const alertVariant =
        availability?.tone === "error"
            ? "error"
            : availability?.tone === "warning"
                ? "warning"
                : "info";

    const handleReserve = async () => {
        if (
            !event ||
            !selectedSeat ||
            !availability?.canBook ||
            isOwner
        ) {
            return;
        }

        if (!user) {
            router.push(loginHref);
            return;
        }

        setIsReserving(true);

        try {
            const reservation = await createReservation(
                event.id,
                selectedSeat.seatId,
            );

            saveReservationDetail({
                reservationId: reservation.id,
                eventId: event.id,
                eventTitle: event.title,
                venueName: event.venue.name,
                city: event.venue.city,
                startsAt: event.startsAt,
                seatId: selectedSeat.seatId,
                seatCode: selectedSeat.seatCode,
                row: selectedSeat.row,
                number: selectedSeat.number,
                price: selectedSeat.price,
            });

            toast({
                title: "Seat reserved",
                description: "Your seat is held for 10 minutes.",
                variant: "success",
            });

            router.push(`/reservations/${reservation.id}`);
        } catch (reserveError) {
            toast({
                title: "Couldn't reserve that seat",
                description: getErrorMessage(reserveError),
                variant: "error",
            });

            if (
                reserveError instanceof ApiError &&
                reserveError.status === 409
            ) {
                setSelectedSeatId(null);
                refresh();
            }
        } finally {
            setIsReserving(false);
        }
    };

    if (isLoading) {
        return (
            <PageContainer className="py-10">
                <Skeleton className="h-4 w-52" />

                <div className="mt-6 flex flex-col gap-5 sm:flex-row">
                    <Skeleton className="size-20 shrink-0 rounded-xl" />

                    <div className="flex-1 space-y-3">
                        <Skeleton className="h-6 w-28" />
                        <Skeleton className="h-10 w-2/3" />
                        <Skeleton className="h-4 w-1/2" />
                    </div>
                </div>

                <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
                    <div className="space-y-6">
                        <Skeleton className="h-48 rounded-xl" />
                        <Skeleton className="h-64 rounded-xl" />
                    </div>

                    <Skeleton className="h-96 rounded-xl" />
                </div>
            </PageContainer>
        );
    }

    if (error || !event) {
        return (
            <PageContainer className="py-10">
                <Breadcrumbs
                    items={[
                        { label: "Events", href: "/events" },
                        { label: "Event" },
                    ]}
                />

                <ErrorState
                    className="mt-8"
                    title={
                        error?.status === 404
                            ? "Event not found"
                            : "Unable to load event"
                    }
                    message={
                        error?.status === 404
                            ? "We couldn't find that event. It may have been removed."
                            : (error?.message ?? "Something went wrong. Please try again.")
                    }
                    onRetry={refresh}
                />
            </PageContainer>
        );
    }

    if (event.status === "DRAFT") {
        return (
            <PageContainer className="py-10">
                <Breadcrumbs
                    items={[
                        { label: "Events", href: "/events" },
                        { label: "Event" },
                    ]}
                />

                <EmptyState
                    className="mt-8"
                    icon={EyeOff}
                    title="This event isn't available"
                    description="The organizer hasn't published this event yet. Check back once it goes live."
                    action={
                        isOwner ? (
                            <Link
                                href={`/organizer/events/${event.id}`}
                                className={buttonVariants("primary", "md")}
                            >
                                Manage this draft
                            </Link>
                        ) : undefined
                    }
                />
            </PageContainer>
        );
    }

    return (
        <PageContainer className="py-8 sm:py-10">
            <Breadcrumbs
                items={[
                    { label: "Events", href: "/events" },
                    { label: event.title },
                ]}
            />

            {/* Event header */}
            <div className="mt-6 flex flex-col gap-5 sm:flex-row sm:items-start">
                <div
                    className="flex size-20 shrink-0 flex-col items-center justify-center rounded-xl bg-ink"
                    aria-hidden
                >
                    <span className="text-xs font-semibold tracking-wider text-brand uppercase">
                        {formatMonth(event.startsAt)}
                    </span>

                    <span className="text-3xl leading-none font-semibold text-ink-inverse">
                        {formatDay(event.startsAt)}
                    </span>

                    <span className="mt-0.5 text-xs text-ink-inverse/60">
                        {formatWeekday(event.startsAt)}
                    </span>
                </div>

                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={eventStatusTone(event.status)} dot>
                            {EVENT_STATUS_LABELS[event.status]}
                        </Badge>

                        {isOwner ? (
                            <Badge tone="brand">Your event</Badge>
                        ) : null}
                    </div>

                    <h1 className="mt-3 max-w-3xl text-3xl font-semibold tracking-tight text-balance text-ink sm:text-4xl lg:text-5xl">
                        {event.title}
                    </h1>

                    <div className="mt-4 flex flex-col gap-2 text-sm text-ink-muted sm:flex-row sm:flex-wrap sm:gap-x-6">
                        <span className="flex items-start gap-2">
                            <CalendarDays className="mt-0.5 size-4 shrink-0" aria-hidden />
                            {formatDateTimeRange(event.startsAt, event.endsAt)}
                        </span>

                        <span className="flex items-start gap-2">
                            <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
                            {event.venue.name}, {event.venue.city}
                        </span>
                    </div>
                </div>
            </div>

            {/* Main layout */}
            <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">

                {/* Main content */}
                <div className="min-w-0 space-y-6">

                    {/* About */}
                    <section
                        aria-labelledby="about-event-heading"
                        className="rounded-xl border border-line bg-surface p-6"
                    >
                        <h2
                            id="about-event-heading"
                            className="text-lg font-semibold text-ink"
                        >
                            About this event
                        </h2>

                        <p className="mt-3 text-sm leading-7 whitespace-pre-line text-ink-muted">
                            {event.description ??
                                "The organizer hasn't added a description for this event yet."}
                        </p>
                    </section>

                    {/* Seat map */}
                    <section
                        aria-labelledby="seat-map-heading"
                        className="overflow-hidden rounded-xl border border-line bg-surface"
                    >
                        <div className="border-b border-line p-5 sm:p-6">
                            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                                <div>
                                    <h2
                                        id="seat-map-heading"
                                        className="text-lg font-semibold text-ink"
                                    >
                                        Seat availability
                                    </h2>

                                    <p className="mt-1 text-sm text-ink-muted">
                                        View the seating arrangement and current seat status.
                                    </p>
                                </div>

                                {user ? (
                                    <span className="text-xs text-ink-subtle">
                                        {seats.length} {seats.length === 1 ? "seat" : "seats"} total
                                    </span>
                                ) : null}
                            </div>
                        </div>

                        <div className="p-5 sm:p-6">
                            {authStatus === "loading" ? (
                                <div className="space-y-4">
                                    <Skeleton className="mx-auto h-7 w-2/3" />
                                    <Skeleton className="h-40 w-full rounded-xl" />
                                </div>
                            ) : !user ? (
                                <div className="rounded-xl border border-dashed border-line-strong bg-surface-muted/40 px-5 py-10 text-center">
                                    <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-surface">
                                        <EyeOff className="size-5 text-ink-muted" />
                                    </div>

                                    <h3 className="mt-4 font-semibold text-ink">
                                        Sign in to view the seats
                                    </h3>

                                    <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-ink-muted">
                                        Sign in to see which seats are available, reserved, or booked.
                                        You can then reserve an available seat.
                                    </p>

                                    <Link
                                        href={loginHref}
                                        className={buttonVariants("primary", "md", "mt-5")}
                                    >
                                        Sign in
                                    </Link>
                                </div>
                            ) : seats.length === 0 ? (
                                <div className="rounded-xl border border-dashed border-line-strong px-5 py-10 text-center">
                                    <p className="font-medium text-ink">
                                        No seats available yet
                                    </p>

                                    <p className="mt-2 text-sm text-ink-muted">
                                        The organizer hasn't added seats for this event.
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-6">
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

                                    {/* Stage / screen */}
                                    <div className="mx-auto max-w-xl">
                                        <div className="rounded-t-[50%] border-t-4 border-line-strong pt-3 text-center">
                                            <span className="text-xs font-semibold tracking-[0.25em] text-ink-subtle uppercase">
                                                Stage / Screen
                                            </span>
                                        </div>
                                    </div>

                                    {/* Seats */}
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
                                                            const config =
                                                                SEAT_STATUS_CONFIG[seat.status];

                                                            const isSelected =
                                                                seat.seatId === selectedSeatId;

                                                            const isSelectable =
                                                                canSelectSeats &&
                                                                seat.status === "AVAILABLE";

                                                            return (
                                                                <button
                                                                    key={seat.seatId}
                                                                    type="button"
                                                                    disabled={!isSelectable}
                                                                    aria-pressed={isSelected}
                                                                    aria-label={`Seat ${seat.seatCode}: ${config.label}, ${formatPrice(seat.price)}`}
                                                                    title={`${seat.seatCode} · ${config.label} · ${formatPrice(seat.price)}`}
                                                                    onClick={() => {
                                                                        setSelectedSeatId(
                                                                            seat.seatId,
                                                                        );
                                                                    }}
                                                                    className={cn(
                                                                        "flex size-9 shrink-0 items-center justify-center rounded-md border text-xs font-semibold transition-all",
                                                                        config.className,
                                                                        !isSelectable &&
                                                                            "cursor-not-allowed opacity-65",
                                                                        isSelected &&
                                                                            "border-ink bg-ink text-ink-inverse opacity-100 ring-2 ring-ink ring-offset-2",
                                                                        seat.isMine &&
                                                                            !isSelected &&
                                                                            "ring-2 ring-offset-1 ring-current",
                                                                        isSelectable &&
                                                                            "cursor-pointer hover:-translate-y-0.5 hover:shadow-sm",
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
                                        {canSelectSeats
                                            ? "Select an available seat to reserve it."
                                            : "Seat selection is currently unavailable."}
                                    </p>
                                </div>
                            )}
                        </div>
                    </section>

                    {/* Event details */}
                    <section
                        aria-labelledby="event-details-heading"
                        className="rounded-xl border border-line bg-surface p-6"
                    >
                        <h2
                            id="event-details-heading"
                            className="text-lg font-semibold text-ink"
                        >
                            When and where
                        </h2>

                        <dl className="mt-5 grid gap-6 sm:grid-cols-2">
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
                                    <Clock className="size-4 text-ink-muted" aria-hidden />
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
                    </section>
                </div>

                {/* Reservation sidebar */}
                <aside className="space-y-4 lg:sticky lg:top-24">
                    <div className="overflow-hidden rounded-xl border border-line bg-surface">
                        <div className="border-b border-line p-5">
                            <h2 className="text-lg font-semibold text-ink">
                                Reserve your seat
                            </h2>

                            <p className="mt-1 text-sm leading-6 text-ink-muted">
                                Reserving holds your seat for 10 minutes while you complete
                                the booking.
                            </p>
                        </div>

                        <div className="space-y-4 p-5">
                            {isOwner ? (
                                <Alert
                                    variant="info"
                                    title="You're viewing your own event"
                                    action={
                                        <Link
                                            href={`/organizer/events/${event.id}`}
                                            className={buttonVariants("outline", "sm")}
                                        >
                                            Manage
                                        </Link>
                                    }
                                >
                                    You can view the seat availability here, but cannot
                                    reserve seats for your own event.
                                </Alert>
                            ) : null}

                            {availability &&
                                !availability.canBook &&
                                availability.message ? (
                                    <Alert variant={alertVariant}>
                                        {availability.message}
                                    </Alert>
                                ) : null}

                            {!user && authStatus !== "loading" ? (
                                <div className="space-y-3">
                                    <p className="text-sm leading-6 text-ink-muted">
                                        Sign in to select and reserve a seat for this event.
                                    </p>

                                    <Link
                                        href={loginHref}
                                        className={buttonVariants(
                                            "primary",
                                            "md",
                                            "w-full",
                                        )}
                                    >
                                        Sign in to reserve
                                    </Link>
                                </div>
                            ) : null}

                            {user && !isOwner ? (
                                <>
                                    <div className="space-y-3">
                                        <div className="flex items-center justify-between gap-3 text-sm">
                                            <span className="text-ink-muted">
                                                Selected seat
                                            </span>

                                            <span className="font-medium text-ink">
                                                {selectedSeat?.seatCode ?? "None"}
                                            </span>
                                        </div>

                                        <div className="flex items-center justify-between gap-3 text-sm">
                                            <span className="text-ink-muted">
                                                Price
                                            </span>

                                            <span className="font-medium text-ink">
                                                {selectedSeat
                                                    ? formatPrice(selectedSeat.price)
                                                    : "—"}
                                            </span>
                                        </div>
                                    </div>

                                    <Button
                                        className="w-full"
                                        onClick={handleReserve}
                                        disabled={
                                            !selectedSeat ||
                                            selectedSeat.status !== "AVAILABLE" ||
                                            !availability?.canBook ||
                                            isRefreshing
                                        }
                                        isLoading={isReserving}
                                    >
                                        Reserve seat
                                    </Button>

                                    {!selectedSeat ? (
                                        <p className="text-center text-xs text-ink-subtle">
                                            Select an available seat from the seating map.
                                        </p>
                                    ) : null}
                                </>
                            ) : null}
                        </div>
                    </div>

                    <p className="px-1 text-xs leading-5 text-ink-subtle">
                        Reservations expire after 10 minutes. No payment details are
                        collected in this flow.
                    </p>
                </aside>
            </div>
        </PageContainer>
    );
}