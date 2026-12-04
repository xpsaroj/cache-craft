import { forwardRef, Module } from '@nestjs/common';
import { ReservationsService } from './reservations.service';
import { ReservationsController, EventReservationsController } from './reservations.controller';
import { ReservationsRepository } from './reservations.repository';
import { EventsModule } from '../events/events.module';

@Module({
  controllers: [ReservationsController, EventReservationsController],
  providers: [ReservationsService, ReservationsRepository],
  imports: [forwardRef(() => EventsModule)],
  exports: [ReservationsRepository]
})
export class ReservationsModule {}
