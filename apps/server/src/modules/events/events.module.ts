import { forwardRef, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';

import { EventsService } from './events.service';
import { EventsController } from './events.controller';
import { EventsRepository } from './events.repository';
import { EventsScheduler } from './events.scheduler';
import { EventsProcessor } from './events.processor';
import { BookingsModule } from '../bookings/bookings.module';

@Module({
  controllers: [EventsController],
  providers: [EventsService, EventsRepository, EventsScheduler, EventsProcessor],
  imports: [
    forwardRef(() => BookingsModule),
    BullModule.registerQueue({
      name: 'events',
    }),
  ],
  exports: [EventsRepository],
})
export class EventsModule { }
