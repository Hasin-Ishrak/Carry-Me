import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';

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
        throw new HttpException(
          'Too many tracking lookups. Try again in a minute.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    } catch (error) {
      if (error instanceof HttpException) throw error;
      // Redis is a protection layer; a cache outage should not take tracking offline.
      this.logger.warn(`Rate limit unavailable: ${String(error)}`);
    }

    return true;
  }
}
