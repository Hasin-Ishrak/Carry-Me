import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

import { logErrorEvent, logEvent, logWarnEvent, reasonOf } from '../common/log';

const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6381';

function safeReason(error: unknown): string {
  // Never let a connection URL or credentials reach the log stream.
  return reasonOf(error).replace(/rediss?:\/\/\S+/gi, '[redacted]');
}

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);

  // CONCEPT: Redis - shared connection for cache, rate limits and cron locks.
  readonly client = new Redis(redisUrl, { lazyConnect: false });

  private bullConnectionCount = 0;

  constructor() {
    this.attachConnectionLogs(this.client, 'main', false);
  }

  createBullConnection(label = 'bull'): Redis {
    // BullMQ requires maxRetriesPerRequest: null on its connections.
    const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
    this.bullConnectionCount += 1;
    this.attachConnectionLogs(connection, `${label}-${this.bullConnectionCount}`, true);
    return connection;
  }

  private attachConnectionLogs(connection: Redis, client: string, isBull: boolean): void {
    connection.on('connect', () => {
      logEvent(this.logger, 'Redis', 'connect', 'REDIS_CONNECT', { client });
    });

    connection.on('ready', () => {
      logEvent(this.logger, 'Redis', 'ready', isBull ? 'REDIS_BULL_READY' : 'REDIS_READY', {
        client,
      });
    });

    connection.on('close', () => {
      logWarnEvent(this.logger, 'Redis', 'closed', 'REDIS_CLOSED', {
        client,
        reason: 'connection closed',
      });
    });

    connection.on('reconnecting', (delayMs: number) => {
      logWarnEvent(this.logger, 'Redis', 'reconnecting', 'REDIS_RECONNECTING', {
        client,
        delayMs,
        reason: 'connection lost',
      });
    });

    connection.on('error', (error: unknown) => {
      logErrorEvent(
        this.logger,
        'Redis',
        'error',
        isBull ? 'REDIS_BULL_ERROR' : 'REDIS_ERROR',
        {
          client,
          reason: safeReason(error),
        },
      );
    });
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
