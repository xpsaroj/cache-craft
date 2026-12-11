import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

import { ReservationsRepository } from './reservations.repository';
import { EventsRepository } from '../events/events.repository';
import { EventStatus } from 'src/database/schema';
import { CreateReservationDto } from './dto/create-reservation.dto';

@Injectable()
export class ReservationsService {
    private readonly RESERVATION_DURATION = 10 * 60 * 1000; // 10 mins

    constructor(
        private readonly reservationsRepository: ReservationsRepository,
        private readonly eventsRepository: EventsRepository,

        @InjectQueue('reservations')
        private readonly reservationsQueue: Queue,
    ) { }

    async reserveASeat(eventId: string, userId: string, dto: CreateReservationDto) {
        const event = await this.eventsRepository.findById(eventId);

        if (!event || event.status === EventStatus.DRAFT) {
            throw new NotFoundException('Event not found');
        }

        if (event.status !== EventStatus.PUBLISHED) {
            throw new ConflictException(`Cannot reserve a seat for an event with status ${event.status}`);
        }

        const expiresAt = new Date(
            Date.now() + this.RESERVATION_DURATION,
        );

        const reservation = await this.reservationsRepository.reserve({
            seatId: dto.seatId,
            userId,
            expiresAt,
        });

        if (!reservation) {
            throw new ConflictException("Seat is already reserved");
        }

        await this.reservationsQueue.add(
            'expire-reservation',
            {
                reservationId: reservation.id,
                seatId: reservation.seatId,
                expiresAt: expiresAt.toISOString(),
            },
            {
                delay: this.RESERVATION_DURATION,
                jobId: `expire-${reservation.id}-${expiresAt.getTime()}`,
                attempts: 3,
                backoff: {
                    type: 'exponential',
                    delay: 1000,
                },
                removeOnComplete: true,
                removeOnFail: {
                    count: 1000,
                },
            },
        );

        return reservation;
    }

    async getReservation(userId: string, reservationId: string) {
        const reservation = await this.reservationsRepository.findById(userId, reservationId);

        if (!reservation) {
            throw new NotFoundException('Reservation not found');
        }

        return reservation;
    }

    async getReservations(userId: string) {
        const reservations = await this.reservationsRepository.findMany(userId);

        return reservations;
    }

    async deleteReservation(userId: string, reservationId: string) {
        const deletedReservation = await this.reservationsRepository.delete(userId, reservationId);

        if (!deletedReservation) {
            throw new NotFoundException('Reservation not found');
        }

        return {
            ...deletedReservation,
            deleted: true,
        };
    }
}
