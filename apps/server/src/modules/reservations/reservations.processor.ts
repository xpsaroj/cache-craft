import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';

import { ReservationsRepository } from './reservations.repository';

interface ExpireReservationJob {
    reservationId: string;
    seatId: string;
    expiresAt: string;
}

@Processor('reservations')
export class ReservationsProcessor extends WorkerHost {
    constructor(
        private readonly reservationsRepository: ReservationsRepository,
    ) {
        super();
    }

    async process(job: Job<ExpireReservationJob>) {
        if (job.name !== 'expire-reservation') {
            return;
        }

        const { reservationId, seatId, expiresAt } = job.data;

        await this.reservationsRepository.deleteExpired({
            reservationId,
            seatId,
            expiresAt: new Date(expiresAt),
        });
    }
}