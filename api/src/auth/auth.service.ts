import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { eq } from 'drizzle-orm';
import bcrypt from 'bcrypt';

import { db } from '../db/client';
import { users, zones } from '../db/schema';

@Injectable()
export class AuthService {
  constructor(private readonly jwtService: JwtService) {}

  async login(email: string, password: string) {
    const [user] = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
        zoneId: users.zoneId,
        zoneName: zones.name,
        passwordHash: users.passwordHash,
        phone: users.phone,
        businessName: users.businessName,
        businessType: users.businessType,
        businessDetails: users.businessDetails,
        avatarUrl: users.avatarUrl,
      })
      .from(users)
      .leftJoin(zones, eq(zones.id, users.zoneId))
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);

    if (!user) throw new UnauthorizedException('Invalid email or password');

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) throw new UnauthorizedException('Invalid email or password');

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      zoneId: user.zoneId,
    });

    return {
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        zoneId: user.zoneId,
        zoneName: user.zoneName,
        phone: user.phone,
        businessName: user.businessName,
        businessType: user.businessType,
        businessDetails: user.businessDetails,
        avatarUrl: user.avatarUrl,
      },
    };
  }
}
