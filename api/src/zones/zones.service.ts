import { Injectable } from '@nestjs/common';
import { asc } from 'drizzle-orm';

import { db } from '../db/client';
import { zones } from '../db/schema';

@Injectable()
export class ZonesService {
  findAll() {
    return db
      .select({ id: zones.id, name: zones.name })
      .from(zones)
      .orderBy(asc(zones.name));
  }

  async create(name: string) {
    const [zone] = await db
      .insert(zones)
      .values({ name: name.trim() })
      .returning({ id: zones.id, name: zones.name });
    return zone;
  }
}
