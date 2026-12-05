import { Inject, Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import Redis from "ioredis";

import { REDIS_CLIENT } from "./redis.constants";

@Injectable()
export class RedisService implements OnModuleDestroy {
    private readonly logger = new Logger(RedisService.name);

    constructor(
        @Inject(REDIS_CLIENT)
        readonly client: Redis,
    ) {
        this.client.on("error", (error) => {
            this.logger.error(`Redis connection error: ${error.message}`);
        });
    }

    async onModuleDestroy() {
        await this.client.quit();
    }
}