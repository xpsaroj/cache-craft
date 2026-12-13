import { performance } from "node:perf_hooks";
import { Injectable, Logger } from "@nestjs/common";
import {
    Counter,
    Gauge,
    Registry,
    collectDefaultMetrics,
} from "@prometheus-io/client";

import { RedisService } from "src/redis/redis.service";

export type CacheType = "event" | "event_list";

@Injectable()
export class MetricsService {
    private readonly logger = new Logger(MetricsService.name);
    private readonly registry = new Registry();

    readonly cacheHits: Counter<"cache_type">;
    readonly cacheMisses: Counter<"cache_type">;
    readonly cacheErrors: Counter<"cache_type">;

    readonly redisMemory: Gauge;
    readonly redisConnectedClients: Gauge;
    readonly redisUptime: Gauge;
    readonly redisDbKeys: Gauge;

    readonly redisPingLatency: Gauge;
    readonly redisSlowlogEntries: Gauge;
    readonly redisSlowlogMaxDuration: Gauge;

    constructor(private readonly redisService: RedisService) {
        collectDefaultMetrics({
            register: this.registry,
        });

        this.cacheHits = new Counter({
            name: "redis_cache_hits_total",
            help: "Total number of Redis cache hits",
            labelNames: ["cache_type"],
            registers: [this.registry],
        });

        this.cacheMisses = new Counter({
            name: "redis_cache_misses_total",
            help: "Total number of Redis cache misses",
            labelNames: ["cache_type"],
            registers: [this.registry],
        });

        this.cacheErrors = new Counter({
            name: "redis_cache_errors_total",
            help: "Total number of Redis cache errors",
            labelNames: ["cache_type"],
            registers: [this.registry],
        });

        this.redisMemory = new Gauge({
            name: "redis_memory_used_bytes",
            help: "Memory used by Redis in bytes",
            registers: [this.registry],
        });

        this.redisConnectedClients = new Gauge({
            name: "redis_connected_clients",
            help: "Number of connected Redis clients",
            registers: [this.registry],
        });

        this.redisUptime = new Gauge({
            name: "redis_uptime_seconds",
            help: "Redis server uptime in seconds",
            registers: [this.registry],
        });

        this.redisDbKeys = new Gauge({
            name: "redis_db_keys",
            help: "Total number of keys across Redis databases",
            registers: [this.registry],
        });

        this.redisPingLatency = new Gauge({
            name: "redis_ping_latency_seconds",
            help: "Redis PING round-trip latency in seconds",
            registers: [this.registry],
        });

        this.redisSlowlogEntries = new Gauge({
            name: "redis_slowlog_recent_entries",
            help: "Number of entries returned by the latest Redis SLOWLOG GET 10",
            registers: [this.registry],
        });

        this.redisSlowlogMaxDuration = new Gauge({
            name: "redis_slowlog_max_duration_seconds",
            help: "Maximum execution duration among the latest 10 Redis slowlog entries",
            registers: [this.registry],
        });
    }

    recordCacheHit(type: CacheType) {
        this.cacheHits.inc({ cache_type: type });
    }

    recordCacheMiss(type: CacheType) {
        this.cacheMisses.inc({ cache_type: type });
    }

    recordCacheError(type: CacheType) {
        this.cacheErrors.inc({ cache_type: type });
    }

    private async collectRedisMetrics() {
        try {
            const info = await this.redisService.client.info();

            const getValue = (key: string): number => {
                const match = info.match(
                    new RegExp(`^${key}:(\\d+)`, "m"),
                );

                return match ? Number(match[1]) : 0;
            };

            const keyspaceLines: string[] = info.match(/^db\d+:.*$/gm) ?? [];

            const totalKeys = keyspaceLines.reduce((total: number, line: string) => {
                const match = line.match(/keys=(\d+)/);

                return total + (match ? Number(match[1]) : 0);
            }, 0);

            this.redisMemory.set(getValue("used_memory"));
            this.redisConnectedClients.set(
                getValue("connected_clients"),
            );
            this.redisUptime.set(getValue("uptime_in_seconds"));
            this.redisDbKeys.set(totalKeys);
        } catch (error) {
            this.logger.warn(
                `Failed to collect Redis metrics: ${error instanceof Error ? error.message : String(error)
                }`,
            );
        }
    }

    private async collectRedisPerformanceMetrics() {
        try {
            const start = performance.now();

            await this.redisService.client.ping();

            const duration = performance.now() - start;

            this.redisPingLatency.set(duration / 1000);
        } catch (error) {
            this.logger.warn(
                `Failed to collect Redis latency: ${error instanceof Error ? error.message : String(error)
                }`,
            );
        }

        try {
            const entries = await this.redisService.client.call(
                "SLOWLOG",
                "GET",
                "10",
            ) as unknown[][];

            const durations = entries
                .map((entry) => Number(entry[2]))
                .filter(Number.isFinite);

            this.redisSlowlogEntries.set(entries.length);

            this.redisSlowlogMaxDuration.set(
                Math.max(0, ...durations) / 1_000_000,
            );
        } catch (error) {
            this.logger.warn(
                `Failed to collect Redis slowlog: ${error instanceof Error ? error.message : String(error)
                }`,
            );
        }
    }

    async getMetrics() {
        await this.collectRedisMetrics();
        await this.collectRedisPerformanceMetrics();

        return this.registry.metrics();
    }
}
