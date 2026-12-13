import { Controller, Get, Header } from "@nestjs/common";

import { MetricsService } from "./metrics.service";
import { SkipResponseTransform } from "src/common/decorators/skip-response-transform.decorator";

@Controller("metrics")
export class MetricsController {
    constructor(
        private readonly metricsService: MetricsService,
    ) { }

    @Get()
    @SkipResponseTransform()
    @Header(
        "Content-Type",
        "text/plain; version=0.0.4; charset=utf-8",
    )
    getMetrics() {
        return this.metricsService.getMetrics();
    }
}