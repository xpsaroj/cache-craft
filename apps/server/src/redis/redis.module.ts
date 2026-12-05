import { Global, Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Redis from "ioredis";

import { REDIS_CLIENT } from "./redis.constants";
import { RedisService } from "./redis.service";

@Global()
@Module({
    providers: [
        {
            provide: REDIS_CLIENT,
            inject: [ConfigService],
            useFactory: (configService: ConfigService) => {
                return new Redis({
                    host: configService.getOrThrow<string>("redis.host"),
                    port: configService.getOrThrow<number>("redis.port"),
                    password: configService.get<string>("redis.password"),
                });
            },
        },
        RedisService,
    ],
    exports: [RedisService],
})
export class RedisModule { }