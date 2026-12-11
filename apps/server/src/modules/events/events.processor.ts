import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { EventsRepository } from './events.repository';

@Processor('events')
export class EventsProcessor extends WorkerHost {
    constructor(
        private readonly eventsRepository: EventsRepository,
    ) {
        super();
    }

    async process(job: Job) {
        if (job.name !== 'update-event-status') {
            return;
        }

        await this.eventsRepository.updateEventStatuses();
    }
}