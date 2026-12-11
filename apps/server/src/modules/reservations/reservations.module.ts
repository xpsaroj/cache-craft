import { forwardRef, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';

import { ReservationsService } from './reservations.service';
import { ReservationsController, EventReservationsController } from './reservations.controller';
import { ReservationsRepository } from './reservations.repository';
import { ReservationsProcessor } from './reservations.processor';
import { EventsModule } from '../events/events.module';

@Module({
  controllers: [ReservationsController, EventReservationsController],
  providers: [ReservationsService, ReservationsRepository, ReservationsProcessor],
  imports: [
    forwardRef(() => EventsModule),
    BullModule.registerQueue({
      name: 'reservations',
    }),
  ],
  exports: [ReservationsRepository]
})
export class ReservationsModule { }
