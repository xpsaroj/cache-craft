import { Module } from '@nestjs/common';
import { ConfigModule } from "@nestjs/config";
import { APP_GUARD } from '@nestjs/core';
import {
  ThrottlerGuard,
  ThrottlerModule,
  seconds,
} from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';

import { resolveEnvFilePath, validate } from "./config/env.validation";
import configuration from './config/configuration';
import { DatabaseModule } from "./database/database.module";
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { EventsModule } from './modules/events/events.module';
import { ReservationsModule } from './modules/reservations/reservations.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { VenuesModule } from './modules/venues/venues.module';
import { RedisModule } from './redis/redis.module';
import { SessionsModule } from './modules/sessions/sessions.module';
import { RedisService } from './redis/redis.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: resolveEnvFilePath(),
      validate,
      load: [configuration]
    }),
    ThrottlerModule.forRootAsync({
      imports: [RedisModule],
      inject: [RedisService],
      useFactory: (redisService: RedisService) => ({
        throttlers: [
          {
            name: 'default',
            ttl: seconds(60),
            limit: 100,
          },
        ],
        storage: new ThrottlerStorageRedisService(
          redisService.client,
        ),
      }),
    }),
    DatabaseModule,
    AuthModule,
    UsersModule,
    EventsModule,
    ReservationsModule,
    BookingsModule,
    VenuesModule,
    RedisModule,
    SessionsModule
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule { }
