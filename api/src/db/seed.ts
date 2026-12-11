import '../load-env';

import bcrypt from 'bcrypt';
import { eq } from 'drizzle-orm';

import { db, pool } from './client';
import { users, zones } from './schema';

const PASSWORD = 'Password123!';

const ZONE_1 = '11111111-1111-4111-8111-111111111111';
const ZONE_2 = '22222222-2222-4222-8222-222222222222';

const ADMIN_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MERCHANT_1_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
const MERCHANT_2_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
const RIDER_1_ID = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
const RIDER_2_ID = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2';
const RIDER_3_ID = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3';
const RIDER_4_ID = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc4';

async function seed(): Promise<void> {
  const passwordHash = await bcrypt.hash(PASSWORD, 10);

  await db
    .insert(zones)
    .values([
      { id: ZONE_1, name: 'Dhaka North' },
      { id: ZONE_2, name: 'Dhaka South' },
    ])
    .onConflictDoUpdate({
      target: zones.id,
      set: { name: zones.name },
    });

  const seedUsers = [
    {
      id: ADMIN_ID,
      name: 'Admin',
      email: 'admin@carryme.test',
      role: 'ADMIN' as const,
      zoneId: null,
    },
    {
      id: MERCHANT_1_ID,
      name: 'Merchant One',
      email: 'merchant1@carryme.test',
      role: 'MERCHANT' as const,
      zoneId: null,
    },
    {
      id: MERCHANT_2_ID,
      name: 'Merchant Two',
      email: 'merchant2@carryme.test',
      role: 'MERCHANT' as const,
      zoneId: null,
    },
    {
      id: RIDER_1_ID,
      name: 'rider1',
      email: 'rider1@carryme.test',
      role: 'RIDER' as const,
      zoneId: ZONE_1,
    },
    {
      id: RIDER_2_ID,
      name: 'rider2',
      email: 'rider2@carryme.test',
      role: 'RIDER' as const,
      zoneId: ZONE_1,
    },
    {
      id: RIDER_3_ID,
      name: 'rider3',
      email: 'rider3@carryme.test',
      role: 'RIDER' as const,
      zoneId: ZONE_2,
    },
    {
      id: RIDER_4_ID,
      name: 'rider4',
      email: 'rider4@carryme.test',
      role: 'RIDER' as const,
      zoneId: ZONE_2,
    },
  ];

  for (const user of seedUsers) {
    await db
      .insert(users)
      .values({ ...user, passwordHash })
      .onConflictDoUpdate({
        target: users.id,
        set: {
          name: user.name,
          email: user.email,
          passwordHash,
          role: user.role,
          zoneId: user.zoneId,
        },
      });
  }

  const allZones = await db.select({ id: zones.id, name: zones.name }).from(zones);
  const allUsers = await db
    .select({ name: users.name, email: users.email, role: users.role, zoneId: users.zoneId })
    .from(users)
    .where(eq(users.role, 'RIDER'));

  console.log('\nCarry Me seed complete');
  console.log('Zones:');
  for (const zone of allZones) {
    console.log(`  ${zone.id}  ${zone.name}`);
  }
  console.log(`\nPassword for every account: ${PASSWORD}`);
  console.log('Accounts:');
  for (const user of seedUsers) {
    console.log(`  ${user.role.padEnd(8)} ${user.email.padEnd(26)} (${user.name})`);
  }
  console.log('\nRider roster:');
  for (const rider of allUsers) {
    const zone = allZones.find((item) => item.id === rider.zoneId);
    console.log(`  ${rider.email.padEnd(26)} ${zone?.name ?? 'no zone'}`);
  }
  console.log('');
}

seed()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
