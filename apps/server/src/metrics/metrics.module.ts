import { Global, Module } from "@nestjs/common";

import { RedisModule } from "src/redis/redis.module";
import { MetricsController } from "./metrics.controller";
import { MetricsService } from "./metrics.service";

@Global()
@Module({
    imports: [RedisModule],
    controllers: [MetricsController],
    providers: [MetricsService],
    exports: [MetricsService],
})
export class MetricsModule { }