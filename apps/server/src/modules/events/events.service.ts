import {
    Injectable,
    BadRequestException,
    NotFoundException,
    ConflictException,
    ForbiddenException,
    Logger,
} from '@nestjs/common';

import { EventStatus, UserRole, BookingStatus } from 'src/database/schema';
import { RedisService } from 'src/redis/redis.service';
import { MetricsService } from 'src/metrics/metrics.service';
import { EventsRepository } from './events.repository';
import { BookingsRepository } from '../bookings/bookings.repository';
import { CreateEventDto } from './dto/create-event.dto';
import { FindEventsDto } from './dto/find-events.dto';
import { UpdateEventsDto } from './dto/update-events.dto';
import { CreateEventSeatsDto } from './dto/create-event-seats.dto';
import { FindEventsFilters, UpdateEventData } from './events.types';
import { validateEventDates } from './events.validation';

@Injectable()
export class EventsService {
    constructor(
        private readonly eventsRepository: EventsRepository,
        private readonly bookingsRepository: BookingsRepository,
        private readonly redisService: RedisService,
        private readonly metricsService: MetricsService,
    ) { }

    private readonly logger = new Logger(EventsService.name);

    private getEventCacheKey(eventId: string) {
        return `events:${eventId}`;
    }

    private getEventsCacheKey(filters: FindEventsFilters) {
        const normalizedFilters = Object.fromEntries(
            Object.entries(filters)
                .filter(([, value]) => value !== undefined && value !== null)
                .sort(([a], [b]) => a.localeCompare(b)),
        );

        return `events:list:${JSON.stringify(normalizedFilters)}`;
    }

    private async invalidateEventCache(eventId: string) {
        try {
            await this.redisService.client.del(
                this.getEventCacheKey(eventId),
            );

            let cursor = "0";

            do {
                const [nextCursor, keys] =
                    await this.redisService.client.scan(
                        cursor,
                        "MATCH",
                        "events:list:*",
                        "COUNT",
                        100,
                    );

                cursor = nextCursor;

                if (keys.length > 0) {
                    await this.redisService.client.del(...keys);
                }
            } while (cursor !== "0");
        } catch (error) {
            this.logger.warn(`Failed to invalidate event cache: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    private requireEventOwnership<T extends { organizerId: string }>(
        event: T | undefined,
        organizerId: string,
    ): T {
        if (!event) {
            throw new NotFoundException('Event not found.');
        }

        if (event.organizerId !== organizerId) {
            throw new ForbiddenException(
                'You are not allowed to perform this action on this event.',
            );
        }

        return event;
    }

    private requireEventStatus(
        status: EventStatus,
        allowedStatuses: EventStatus[],
        action: string,
    ): void {
        if (!allowedStatuses.includes(status)) {
            throw new ConflictException(
                `Cannot ${action} an event with status ${status}.`,
            );
        }
    }

    async createEvent(organizerId: string, dto: CreateEventDto) {
        const dates = {
            startsAt: new Date(dto.startsAt),
            endsAt: new Date(dto.endsAt),
            bookingOpensAt: new Date(dto.bookingOpensAt),
            bookingClosesAt: new Date(dto.bookingClosesAt),
        };

        validateEventDates(dates);

        const event = await this.eventsRepository.create({
            ...dto,
            ...dates,
            organizerId,
        });

        await this.invalidateEventCache(event.id);

        return event;
    }

    async getAnEvent(eventId: string) {
        const cacheKey = this.getEventCacheKey(eventId);

        // Check redis
        try {
            const cachedEvent = await this.redisService.client.get(cacheKey);

            if (cachedEvent) {
                try {
                    const event = JSON.parse(cachedEvent)
                    this.metricsService.recordCacheHit('event');
                    return event;
                } catch {
                    this.metricsService.recordCacheError('event');
                    // Invalid cached data: fall back to pg
                    await this.redisService.client.del(cacheKey);
                }
            }
        } catch (error) {
            this.metricsService.recordCacheError('event');
            this.logger.warn(`Redis cache read failed: ${error instanceof Error ? error.message : String(error)}`);
        }

        this.metricsService.recordCacheMiss('event');
        // Cache miss: query pg
        const event = await this.eventsRepository.findById(eventId);

        if (!event) {
            throw new NotFoundException('Event not found.');
        }

        // Populate redis
        try {
            await this.redisService.client.set(
                cacheKey,
                JSON.stringify(event),
                'EX',
                300,
            );
        } catch (error) {
            this.metricsService.recordCacheError('event');
            this.logger.warn(`Redis cache write failed: ${error instanceof Error ? error.message : String(error)}`);
        }

        return event;
    }

    async getEvents(dto: FindEventsDto) {
        const filters: FindEventsFilters = {
            page: dto.page,
            limit: dto.limit,
            ...(dto.title && { title: dto.title }),
            ...(dto.description && { description: dto.description }),
            ...(dto.startsAfter && {
                startsAfter: new Date(dto.startsAfter),
            }),
            ...(dto.endsBefore && {
                endsBefore: new Date(dto.endsBefore),
            }),
            ...(dto.status && { status: dto.status }),
            ...(dto.venueId && { venueId: dto.venueId }),
            ...(dto.organizerId && { organizerId: dto.organizerId }),
        };

        const cacheKey = this.getEventsCacheKey(filters);

        try {
            const cachedEvents = await this.redisService.client.get(cacheKey);

            if (cachedEvents) {
                try {
                    const events = JSON.parse(cachedEvents);
                    this.metricsService.recordCacheHit('event_list');
                    return events;
                } catch {
                    this.metricsService.recordCacheError('event_list');
                    await this.redisService.client.del(cacheKey);
                }
            }
        } catch (error) {
            this.metricsService.recordCacheError('event_list');
            this.logger.warn(`Redis cache read failed: ${error instanceof Error ? error.message : String(error)}`);
        }

        this.metricsService.recordCacheMiss('event_list');

        const events = await this.eventsRepository.findMany(filters);

        try {
            await this.redisService.client.set(
                cacheKey,
                JSON.stringify(events),
                'EX',
                120,
            );
        } catch (error) {
            this.metricsService.recordCacheError('event_list');
            this.logger.warn(`Redis cache write failed: ${error instanceof Error ? error.message : String(error)}`);
        }

        return events;
    }

    async updateEvent(
        organizerId: string,
        eventId: string,
        dto: UpdateEventsDto,
    ) {
        const metadata = this.requireEventOwnership(
            await this.eventsRepository.findMetadataById(eventId),
            organizerId,
        );

        this.requireEventStatus(
            metadata.status,
            [EventStatus.DRAFT, EventStatus.PUBLISHED],
            'update',
        );

        const dates = {
            startsAt: dto.startsAt
                ? new Date(dto.startsAt)
                : metadata.startsAt,
            endsAt: dto.endsAt
                ? new Date(dto.endsAt)
                : metadata.endsAt,
            bookingOpensAt: dto.bookingOpensAt
                ? new Date(dto.bookingOpensAt)
                : metadata.bookingOpensAt,
            bookingClosesAt: dto.bookingClosesAt
                ? new Date(dto.bookingClosesAt)
                : metadata.bookingClosesAt,
        };

        validateEventDates(dates);

        const data: UpdateEventData = {};

        if (dto.venueId !== undefined) data.venueId = dto.venueId;
        if (dto.title !== undefined) data.title = dto.title;
        if (dto.description !== undefined) data.description = dto.description;

        if (dto.startsAt !== undefined) data.startsAt = dates.startsAt;
        if (dto.endsAt !== undefined) data.endsAt = dates.endsAt;
        if (dto.bookingOpensAt !== undefined) {
            data.bookingOpensAt = dates.bookingOpensAt;
        }
        if (dto.bookingClosesAt !== undefined) {
            data.bookingClosesAt = dates.bookingClosesAt;
        }

        if (Object.keys(data).length === 0) {
            throw new BadRequestException(
                'At least one field must be provided for an update.',
            );
        }

        const updatedEvent = await this.eventsRepository.update(
            organizerId,
            eventId,
            data,
        );

        if (!updatedEvent) {
            return this.handleEventMutationFailure(
                organizerId,
                eventId,
                'update',
            );
        }

        await this.invalidateEventCache(eventId);

        return updatedEvent;
    }

    async deleteEvent(organizerId: string, eventId: string) {
        const booking = await this.bookingsRepository.findByEventId(eventId);

        if (booking) {
            throw new ConflictException(
                'Cannot delete an event with existing bookings.',
            );
        }

        const event = await this.eventsRepository.delete(organizerId, eventId);

        if (event) {
            await this.invalidateEventCache(eventId);

            return {
                id: event.id,
                deleted: true,
            };
        }

        return this.handleEventMutationFailure(organizerId, eventId, 'delete');
    }

    async publishEvent(organizerId: string, eventId: string) {
        const event = await this.eventsRepository.changeStatus(
            organizerId,
            eventId,
            EventStatus.PUBLISHED,
            [EventStatus.DRAFT],
        );

        if (event) {
            await this.invalidateEventCache(eventId);
            return event;
        }

        return this.handleEventMutationFailure(organizerId, eventId, 'publish');
    }

    async unpublishEvent(organizerId: string, eventId: string) {
        const booking = await this.bookingsRepository.findByEventId(eventId);

        if (booking) {
            throw new ConflictException(
                'Cannot unpublish an event with existing bookings.',
            );
        }

        const event = await this.eventsRepository.changeStatus(
            organizerId,
            eventId,
            EventStatus.DRAFT,
            [EventStatus.PUBLISHED],
        );

        if (event) {
            await this.invalidateEventCache(eventId);
            return event;
        }

        return this.handleEventMutationFailure(organizerId, eventId, 'unpublish');
    }

    async cancelEvent(organizerId: string, eventId: string) {
        const booking = await this.bookingsRepository.findByEventId(eventId);

        if (booking) {
            throw new ConflictException(
                'Cannot cancel an event with existing bookings.',
            );
        }

        const event = await this.eventsRepository.changeStatus(
            organizerId,
            eventId,
            EventStatus.CANCELLED,
            [EventStatus.DRAFT, EventStatus.PUBLISHED],
        );

        if (event) {
            await this.invalidateEventCache(eventId);
            return event;
        }

        return this.handleEventMutationFailure(organizerId, eventId, 'cancel');
    }

    private async handleEventMutationFailure(
        organizerId: string,
        eventId: string,
        action: string,
    ): Promise<never> {
        const metadata = await this.eventsRepository.findMetadataById(eventId);

        if (!metadata) {
            throw new NotFoundException('Event not found');
        }

        if (metadata.organizerId !== organizerId) {
            throw new ForbiddenException(
                'You are not allowed to perform this action on this event',
            );
        }

        throw new ConflictException(
            `Cannot ${action} an event with status ${metadata.status}.`,
        );
    }

    async getEventSeats(eventId: string, userId: string, role: UserRole) {
        const event = await this.eventsRepository.findMetadataById(eventId);

        if (!event) {
            throw new NotFoundException("Event not found");
        }

        if (role === UserRole.ORGANIZER && event.organizerId !== userId) {
            throw new ForbiddenException("You cannot view this event's seats");
        }

        const seats = await this.eventsRepository.getSeatOverview(eventId);

        return seats.map((seat) => {
            const status = seat.reservationId
                ? "RESERVED"
                : seat.bookingStatus === BookingStatus.PENDING
                    ? "PENDING"
                    : seat.bookingStatus === BookingStatus.CONFIRMED
                        ? "BOOKED"
                        : "AVAILABLE";

            const isMine =
                seat.reservationUserId === userId ||
                seat.bookingUserId === userId;

            return {
                seatId: seat.seatId,
                seatCode: seat.seatCode,
                row: seat.row,
                number: seat.number,
                price: seat.price,
                status,
                isMine,

                ...(role === UserRole.ORGANIZER
                    ? {
                        reservation: seat.reservationId
                            ? {
                                id: seat.reservationId,
                                userId: seat.reservationUserId,
                                expiresAt: seat.reservationExpiresAt,
                            }
                            : null,
                        booking: seat.bookingId
                            ? {
                                id: seat.bookingId,
                                userId: seat.bookingUserId,
                                status: seat.bookingStatus,
                            }
                            : null,
                    }
                    : {
                        reservation: isMine && seat.reservationId
                            ? {
                                id: seat.reservationId,
                                expiresAt: seat.reservationExpiresAt,
                            }
                            : null,
                        booking: isMine && seat.bookingId
                            ? {
                                id: seat.bookingId,
                                status: seat.bookingStatus,
                            }
                            : null,
                    }),
            };
        });
    }

    async createEventSeats(
        organizerId: string,
        eventId: string,
        dto: CreateEventSeatsDto
    ) {
        const event = this.requireEventOwnership(
            await this.eventsRepository.findMetadataById(eventId),
            organizerId,
        );

        this.requireEventStatus(
            event.status,
            [EventStatus.DRAFT],
            'create seats for',
        );
        const seats = dto.rows.flatMap(({ row, seatCount, price }) => {
            const normalizedRow = row.toUpperCase();

            return Array.from({ length: seatCount }, (_, index) => {
                const number = index + 1;

                return {
                    seatCode: `${normalizedRow}-${number}`,
                    row: normalizedRow,
                    number,
                    price: price.toString(),
                };
            });
        });

        return this.eventsRepository.createSeats(eventId, { seats });
    }
}
