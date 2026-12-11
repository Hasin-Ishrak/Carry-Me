import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6381';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);

  // CONCEPT: Redis - shared connection for cache, rate limits and cron locks.
  readonly client = new Redis(redisUrl, { lazyConnect: false });

  createBullConnection(): Redis {
    // BullMQ requires maxRetriesPerRequest: null on its connections.
    return new Redis(redisUrl, { maxRetriesPerRequest: null });
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.client.quit();
    } catch (error) {
      this.logger.warn(`Redis shutdown: ${String(error)}`);
      this.client.disconnect();
    }
  }
}
