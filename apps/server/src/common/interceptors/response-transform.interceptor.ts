import {
    CallHandler,
    ExecutionContext,
    Injectable,
    NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { map, Observable } from 'rxjs';

import { SKIP_RESPONSE_TRANSFORM } from '../decorators/skip-response-transform.decorator';

@Injectable()
export class ResponseTransformInterceptor<T>
    implements NestInterceptor<T, unknown> {

    constructor(private readonly reflector: Reflector) { }

    intercept(
        context: ExecutionContext,
        next: CallHandler<T>,
    ): Observable<unknown> {
        const skipTransform = this.reflector.getAllAndOverride<boolean>(
            SKIP_RESPONSE_TRANSFORM,
            [context.getHandler(), context.getClass()],
        );

        if (skipTransform) {
            return next.handle();
        }

        return next.handle().pipe(
            map((result) => {
                if (
                    result !== null &&
                    typeof result === 'object' &&
                    'data' in result &&
                    'message' in result
                ) {
                    return {
                        success: true as const,
                        data: result.data,
                        message: result.message as string,
                    };
                }

                return {
                    success: true as const,
                    data: result,
                };
            }),
        );
    }
}