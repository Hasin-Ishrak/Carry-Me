import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import bcrypt from 'bcrypt';

import type { AuthUser, Role } from '../common/domain';
import { logEvent, logWarnEvent } from '../common/log';
import { CloudinaryService, type UploadFileInput } from '../cloudinary/cloudinary.service';
import { db } from '../db/client';
import { users, zones } from '../db/schema';

const publicUserColumns = {
  id: users.id,
  name: users.name,
  email: users.email,
  role: users.role,
  zoneId: users.zoneId,
  phone: users.phone,
  businessName: users.businessName,
  businessType: users.businessType,
  businessDetails: users.businessDetails,
  avatarUrl: users.avatarUrl,
  createdAt: users.createdAt,
};

const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(private readonly cloudinary: CloudinaryService) {}

  findAll() {
    return db.select(publicUserColumns).from(users).orderBy(asc(users.name));
  }

  async findMe(user: AuthUser) {
    const [row] = await db
      .select(publicUserColumns)
      .from(users)
      .where(eq(users.id, user.id))
      .limit(1);
    if (!row) throw new NotFoundException('User not found');
    return row;
  }

  async updateMe(
    user: AuthUser,
    input: {
      name?: string;
      phone?: string;
      businessName?: string;
      businessType?: string;
      businessDetails?: string;
      avatarUrl?: string;
      zoneId?: string;
    },
  ) {
    const values: Partial<typeof users.$inferInsert> = {};

    if (input.name !== undefined) {
      if (!input.name) throw new BadRequestException('Name cannot be empty');
      values.name = input.name;
    }
    if (input.phone !== undefined) values.phone = input.phone || null;
    if (input.avatarUrl !== undefined) {
      values.avatarUrl = input.avatarUrl || null;
    }

    if (
      input.businessName !== undefined ||
      input.businessType !== undefined ||
      input.businessDetails !== undefined
    ) {
      if (user.role !== 'MERCHANT') {
        throw new BadRequestException('Business details are only available to merchants');
      }
      if (input.businessName !== undefined) {
        values.businessName = input.businessName || null;
      }
      if (input.businessType !== undefined) {
        values.businessType = input.businessType || null;
      }
      if (input.businessDetails !== undefined) {
        values.businessDetails = input.businessDetails || null;
      }
    }

    if (input.zoneId !== undefined) {
      if (user.role !== 'RIDER') {
        throw new BadRequestException('Only riders can change their delivery region');
      }
      const [zone] = await db
        .select({ id: zones.id, name: zones.name })
        .from(zones)
        .where(eq(zones.id, input.zoneId))
        .limit(1);
      if (!zone) throw new BadRequestException('That delivery region does not exist');
      values.zoneId = zone.id;
      logEvent(this.logger, 'Profile', 'rider.region.changed', 'PROFILE_REGION_UPDATED', {
        userId: user.id,
        zone: zone.name,
      });
    }

    if (Object.keys(values).length === 0) return this.findMe(user);

    const [row] = await db
      .update(users)
      .set(values)
      .where(eq(users.id, user.id))
      .returning(publicUserColumns);

    if (!row) throw new NotFoundException('User not found');

    logEvent(this.logger, 'Profile', 'profile.updated', 'PROFILE_UPDATED', {
      userId: user.id,
      role: user.role,
      fields: Object.keys(values).join(','),
    });
    return row;
  }

  async changePassword(user: AuthUser, currentPassword: string, newPassword: string) {
    const [row] = await db
      .select({ id: users.id, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, user.id))
      .limit(1);
    if (!row) throw new NotFoundException('User not found');

    const matches = await bcrypt.compare(currentPassword, row.passwordHash);
    if (!matches) {
      logWarnEvent(this.logger, 'Profile', 'password.rejected', 'PROFILE_PASSWORD_REJECTED', {
        userId: user.id,
        reason: 'current password mismatch',
      });
      throw new BadRequestException('Your current password is not correct');
    }

    if (currentPassword === newPassword) {
      throw new BadRequestException('Choose a new password that differs from the current one');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await db.update(users).set({ passwordHash }).where(eq(users.id, user.id));

    logEvent(this.logger, 'Profile', 'password.changed', 'PROFILE_PASSWORD_CHANGED', {
      userId: user.id,
    });
    return { updated: true };
  }

  async updateAvatar(user: AuthUser, file: UploadFileInput | undefined) {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Choose an image for your avatar');
    }
    if (!AVATAR_TYPES.includes(file.mimetype)) {
      throw new BadRequestException('Avatar must be a JPEG, PNG, or WebP image');
    }
    if (file.size > MAX_AVATAR_BYTES) {
      throw new BadRequestException('Avatar must be 2 MB or smaller');
    }

    const [existing] = await db
      .select({ avatarPublicId: users.avatarPublicId })
      .from(users)
      .where(eq(users.id, user.id))
      .limit(1);

    const asset = await this.cloudinary.upload(file, `carry-me/avatars/${user.id}`);
    const [row] = await db
      .update(users)
      .set({ avatarUrl: asset.secureUrl, avatarPublicId: asset.publicId })
      .where(eq(users.id, user.id))
      .returning(publicUserColumns);

    if (existing?.avatarPublicId) {
      await this.cloudinary.destroy(existing.avatarPublicId);
    }

    logEvent(this.logger, 'Profile', 'avatar.updated', 'PROFILE_AVATAR_UPDATED', {
      userId: user.id,
      bytes: asset.bytes,
    });
    return row;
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

    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, input.email.toLowerCase()))
      .limit(1);
    if (existing) throw new ConflictException('A user with that email already exists');

    const passwordHash = await bcrypt.hash(input.password, 10);
    const [row] = await db
      .insert(users)
      .values({
        name: input.name,
        email: input.email.toLowerCase(),
        passwordHash,
        role: input.role,
        zoneId: input.zoneId ?? null,
      })
      .returning(publicUserColumns);

    logEvent(this.logger, 'Users', 'user.created', 'USER_CREATED', {
      userId: row.id,
      role: row.role,
    });
    return row;
  }
}
