import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes, randomUUID, createHash } from 'node:crypto';

import { RedisService } from 'src/redis/redis.service';

const ROTATE_SESSION_SCRIPT = `
  local sessionData = redis.call('GET', KEYS[1])

  if not sessionData then
    return {0}
  end

  local session = cjson.decode(sessionData)

  if session.refreshTokenHash ~= ARGV[1] then
    return {0}
  end

  session.refreshTokenHash = ARGV[2]

  redis.call('SET', KEYS[1], cjson.encode(session), 'EX', ARGV[3])

  return {1, session.userId}
`;

@Injectable()
export class SessionsService {
    constructor(
        private readonly redisService: RedisService,
        private readonly configService: ConfigService,
    ) { }

    async createSession(userId: string) {
        const sessionId = randomUUID();
        const refreshTokenSecret = randomBytes(32).toString('base64url');

        const refreshToken = `${sessionId}.${refreshTokenSecret}`;

        const refreshTokenHash = createHash('sha256')
            .update(refreshTokenSecret)
            .digest('hex');

        const expiresIn = this.configService.getOrThrow<number>(
            'auth.refreshTokenExpiresIn',
        );

        const session = {
            userId,
            refreshTokenHash,
        };

        await this.redisService.client.set(
            `auth:session:${sessionId}`,
            JSON.stringify(session),
            'EX',
            expiresIn,
        );

        await this.redisService.client.sadd(
            `auth:user:${userId}:sessions`,
            sessionId,
        );

        return {
            refreshToken,
            expiresIn,
        };
    }

    async rotateRefreshToken(refreshToken: string) {
        const [sessionId, refreshTokenSecret, ...extra] = refreshToken.split('.');

        if (!sessionId || !refreshTokenSecret || extra.length > 0) {
            throw new UnauthorizedException('Invalid refresh token.');
        }

        const oldTokenHash = createHash('sha256')
            .update(refreshTokenSecret)
            .digest('hex');

        const newTokenSecret = randomBytes(32).toString('base64url');

        const newRefreshToken = `${sessionId}.${newTokenSecret}`;

        const newTokenHash = createHash('sha256')
            .update(newTokenSecret)
            .digest('hex');

        const expiresIn = this.configService.getOrThrow<number>(
            'auth.refreshTokenExpiresIn',
        );

        const result = await this.redisService.client.eval(
            ROTATE_SESSION_SCRIPT,
            1,
            `auth:session:${sessionId}`,
            oldTokenHash,
            newTokenHash,
            String(expiresIn),
        ) as [number, string?];

        if (result[0] !== 1 || !result[1]) {
            throw new UnauthorizedException('Invalid or expired refresh token.');
        }

        return {
            userId: result[1],
            refreshToken: newRefreshToken,
            expiresIn,
        };
    }

    async revokeSession(
        refreshToken: string,
        userId: string,
    ): Promise<void> {
        const [sessionId, secret] = refreshToken.split('.');

        if (!sessionId || !secret) return;

        const tokenHash = createHash('sha256')
            .update(secret)
            .digest('hex');

        const script = `
    local sessionData = redis.call('GET', KEYS[1])

    if not sessionData then
      return 0
    end

    local session = cjson.decode(sessionData)

    if session.userId ~= ARGV[1] then
      return 0
    end

    if session.refreshTokenHash ~= ARGV[2] then
      return 0
    end

    redis.call('DEL', KEYS[1])
    redis.call('SREM', KEYS[2], ARGV[3])

    return 1
  `;

        await this.redisService.client.eval(
            script,
            2,
            `auth:session:${sessionId}`,
            `auth:user:${userId}:sessions`,
            userId,
            tokenHash,
            sessionId,
        );
    }

    async revokeAllSessions(userId: string): Promise<void> {
        const script = `
    local sessionIds = redis.call('SMEMBERS', KEYS[1])

    for _, sessionId in ipairs(sessionIds) do
      redis.call('DEL', ARGV[1] .. sessionId)
    end

    redis.call('DEL', KEYS[1])

    return #sessionIds
  `;

        await this.redisService.client.eval(
            script,
            1,
            `auth:user:${userId}:sessions`,
            'auth:session:',
        );
    }
}
