import type { Config } from 'drizzle-kit';
import './src/load-env';

export default {
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url:
      process.env.DATABASE_URL ??
      'postgresql://carry:carry@localhost:5432/carryme',
  },
} satisfies Config;
