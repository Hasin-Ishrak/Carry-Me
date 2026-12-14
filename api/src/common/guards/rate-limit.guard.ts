import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';

import { logEvent, logWarnEvent, reasonOf } from '../log';
import { RedisService } from '../../redis/redis.service';

const WINDOW_SECONDS = 60;
const MAX_REQUESTS = 20;

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly logger = new Logger(RateLimitGuard.name);

  constructor(private readonly redis: RedisService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // CONCEPT: Redis - handwritten fixed-window limiter (INCR + first EXPIRE).
    const request = context.switchToHttp().getRequest<{
      ip?: string;
      socket?: { remoteAddress?: string };
    }>();
    const ip = request.ip ?? request.socket?.remoteAddress ?? 'unknown';
    const key = `ratelimit:track:${ip}`;

    try {
      const count = await this.redis.client.incr(key);
      if (count === 1) {
        await this.redis.client.expire(key, WINDOW_SECONDS);
      }
      if (count > MAX_REQUESTS) {
        logWarnEvent(this.logger, 'Redis', 'rate.blocked', 'REDIS_RATE_LIMIT_BLOCKED', {
          key,
          count,
          limit: MAX_REQUESTS,
          windowSeconds: WINDOW_SECONDS,
        });
        throw new HttpException(
          'Too many tracking lookups. Try again in a minute.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      if (count === 1) {
        logEvent(this.logger, 'Redis', 'rate.window', 'REDIS_RATE_LIMIT_WINDOW', {
          key,
          limit: MAX_REQUESTS,
          windowSeconds: WINDOW_SECONDS,
        });
      }
    } catch (error) {
      if (error instanceof HttpException) throw error;
      // Redis is a protection layer; a cache outage should not take tracking offline.
      logWarnEvent(this.logger, 'Redis', 'rate.unavailable', 'REDIS_RATE_LIMIT_UNAVAILABLE', {
        reason: reasonOf(error),
      });
    }

    return true;
  }
}
