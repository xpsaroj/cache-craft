import {
    Injectable,
    BadRequestException,
    NotFoundException,
    ConflictException,
    ForbiddenException,
} from '@nestjs/common';

import { BookingsRepository } from './bookings.repository';
import { EventsRepository } from '../events/events.repository';
import { EventStatus } from 'src/database/schema';
import { ReservationsRepository } from '../reservations/reservations.repository';
import { CreateBookingDto } from './dto/creat-booking.dto';
import { BookingStatus } from 'src/database/schema';

@Injectable()
export class BookingsService {
    constructor(
        private readonly bookingsRepository: BookingsRepository,
        private readonly eventsRepository: EventsRepository,
        private readonly reservationsRepository: ReservationsRepository,
    ) { }

    async createBooking(
        eventId: string,
        userId: string,
        dto: CreateBookingDto,
    ) {
        const event = await this.eventsRepository.findById(eventId);

        if (!event || event.status === EventStatus.DRAFT) {
            throw new NotFoundException('Event not found.');
        }

        if (event.status !== EventStatus.PUBLISHED) {
            throw new ConflictException(`Cannot book a seat for an event with status ${event.status}`);
        }

        const seats = await this.eventsRepository.findSeatsByIds(
            eventId,
            dto.seatIds,
        );

        if (seats.length !== new Set(dto.seatIds).size) {
            throw new BadRequestException(
                'One or more seats are invalid for this event.',
            );
        }

        const reservations =
            await this.reservationsRepository.findActiveByUserAndSeats(
                userId,
                dto.seatIds,
            );

        if (reservations.length !== new Set(dto.seatIds).size) {
            throw new ConflictException(
                'One or more seats are not actively reserved by you.',
            );
        }

        const totalPrice = seats.reduce(
            (total, seat) => total + Number(seat.price),
            0,
        );

        const unavailableSeatIds =
            await this.bookingsRepository.findUnavailableSeatIds(
                dto.seatIds,
            );

        if (unavailableSeatIds.length > 0) {
            throw new ConflictException(
                `Some seats are already booked: ${unavailableSeatIds.join(", ")}`,
            );
        }

        const booking = await this.bookingsRepository.create({
            eventId,
            userId,
            totalPrice: totalPrice.toFixed(2),
            seats: seats.map((seat) => ({
                seatId: seat.id,
                price: seat.price,
            })),
        });

        await Promise.all(reservations.map(reservation =>
            this.reservationsRepository.delete(userId, reservation.id))
        )

        return booking;
    }

    async getAllBookings(userId: string) {
        return this.bookingsRepository.findByUserId(userId);
    }

    async getBookingById(userId: string, bookingId: string) {
        const booking = await this.bookingsRepository.findById(userId, bookingId);

        if (!booking) {
            throw new BadRequestException('Booking not found.');
        }

        return booking;
    }

    async cancelBooking(userId: string, bookingId: string) {
        const booking = await this.bookingsRepository.changeStatus(
            userId,
            bookingId,
            BookingStatus.CANCELLED,
            [BookingStatus.PENDING, BookingStatus.CONFIRMED]
        );

        if (!booking) {
            throw new BadRequestException(
                'Booking not found or cannot be cancelled.',
            );
        }

        return booking;
    }

    async confirmBooking(organizerId: string, bookingId: string) {
        const booking = await this.bookingsRepository.findForOrganizer(bookingId);

        if (!booking) {
            throw new NotFoundException('Booking not found.');
        }

        if (booking.organizerId !== organizerId) {
            throw new ForbiddenException(
                'You are not authorized to confirm this booking.',
            );
        }

        if (booking.status !== BookingStatus.PENDING) {
            throw new ConflictException(
                `Cannot confirm a booking with status ${booking.status}.`,
            );
        }

        const confirmedBooking = await this.bookingsRepository.changeStatus(
            booking.userId,
            bookingId,
            BookingStatus.CONFIRMED,
            [BookingStatus.PENDING],
        );

        if (!confirmedBooking) {
            throw new ConflictException(
                'Booking status has changed. Please try again.',
            );
        }

        return confirmedBooking;
    }
}
