import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import bcrypt from 'bcrypt';

import type { Role } from '../common/domain';
import { db } from '../db/client';
import { users, zones } from '../db/schema';

const publicUserColumns = {
  id: users.id,
  name: users.name,
  email: users.email,
  role: users.role,
  zoneId: users.zoneId,
  createdAt: users.createdAt,
};

@Injectable()
export class UsersService {
  findAll() {
    return db.select(publicUserColumns).from(users).orderBy(asc(users.name));
  }

  async create(input: {
    name: string;
    email: string;
    password: string;
    role: Role;
    zoneId?: string;
  }) {
    if (input.role === 'RIDER' && !input.zoneId) {
      throw new BadRequestException('Riders must have a zoneId');
    }
    if (input.role !== 'RIDER' && input.zoneId) {
      throw new BadRequestException('Only riders can have a zoneId');
    }
    if (input.zoneId) {
      const [zone] = await db
        .select({ id: zones.id })
        .from(zones)
        .where(eq(zones.id, input.zoneId))
        .limit(1);
      if (!zone) throw new BadRequestException('Unknown zoneId');
    }

    const passwordHash = await bcrypt.hash(input.password, 10);

    try {
      const [user] = await db
        .insert(users)
        .values({
          name: input.name.trim(),
          email: input.email.toLowerCase(),
          passwordHash,
          role: input.role,
          zoneId: input.zoneId ?? null,
        })
        .returning(publicUserColumns);
      return user;
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('A user with that email already exists');
      }
      throw error;
    }
  }
}
