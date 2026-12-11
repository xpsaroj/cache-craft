import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

@Injectable()
export class EventsScheduler implements OnModuleInit {
    constructor(
        @InjectQueue('events')
        private readonly eventsQueue: Queue,
    ) { }

    async onModuleInit() {
        await this.eventsQueue.upsertJobScheduler(
            'update-event-status',
            {
                every: 3 * 60 * 1000,
            },
            {
                name: 'update-event-status',
                data: {},
                opts: {
                    attempts: 3,
                    backoff: {
                        type: 'exponential',
                        delay: 1000,
                    },
                    removeOnComplete: true,
                    removeOnFail: 1000,
                },
            },
        );
    }
}
