import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Native Node env loading: check the current directory first, then the monorepo root.
// This file must be imported before anything that reads process.env.
const candidates = [
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), '..', '.env'),
];

for (const file of candidates) {
  if (existsSync(file)) {
    process.loadEnvFile(file);
    break;
  }
}
