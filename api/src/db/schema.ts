import {
  boolean,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import type {
  AttachmentKind,
  AttachmentStatus,
  FailureReason,
  ParcelStatus,
  PaymentType,
  Role,
} from '../common/domain';

const timestamptz = (name: string) =>
  timestamp(name, { withTimezone: true, mode: 'date' });

export const zones = pgTable('zones', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
});

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    role: text('role').$type<Role>().notNull(),
    zoneId: uuid('zone_id').references(() => zones.id, { onDelete: 'set null' }),
    phone: text('phone'),
    businessName: text('business_name'),
    businessType: text('business_type'),
    businessDetails: text('business_details'),
    avatarUrl: text('avatar_url'),
    avatarPublicId: text('avatar_public_id'),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
  },
  (table) => [uniqueIndex('users_email_unique').on(table.email)],
);

export const parcels = pgTable(
  'parcels',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    trackingNo: text('tracking_no').notNull(),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => users.id),
    riderId: uuid('rider_id').references(() => users.id, { onDelete: 'set null' }),
    zoneId: uuid('zone_id')
      .notNull()
      .references(() => zones.id),
    receiverName: text('receiver_name').notNull(),
    receiverPhone: text('receiver_phone').notNull(),
    receiverAddress: text('receiver_address').notNull(),
    area: text('area'),
    codAmount: integer('cod_amount').notNull(),
    paymentType: text('payment_type').$type<PaymentType>().notNull().default('COD'),
    status: text('status').$type<ParcelStatus>().notNull().default('PENDING'),
    attempts: integer('attempts').notNull().default(0),
    isDelayed: boolean('is_delayed').notNull().default(false),
    offerExpiresAt: timestamptz('offer_expires_at'),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    updatedAt: timestamptz('updated_at').notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('parcels_tracking_no_unique').on(table.trackingNo),
    index('parcels_merchant_id_idx').on(table.merchantId),
    index('parcels_rider_id_idx').on(table.riderId),
    index('parcels_status_idx').on(table.status),
  ],
);

export const parcelEvents = pgTable(
  'parcel_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    parcelId: uuid('parcel_id')
      .notNull()
      .references(() => parcels.id, { onDelete: 'cascade' }),
    status: text('status').$type<ParcelStatus>().notNull(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    note: text('note'),
    reasonCode: text('reason_code').$type<FailureReason | null>(),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
  },
  (table) => [index('parcel_events_parcel_id_idx').on(table.parcelId)],
);

export const merchantDailySummaries = pgTable(
  'merchant_daily_summaries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => users.id),
    date: date('date', { mode: 'string' }).notNull(),
    totalOrders: integer('total_orders').notNull().default(0),
    prepaidOrders: integer('prepaid_orders').notNull().default(0),
    delivered: integer('delivered').notNull().default(0),
    failed: integer('failed').notNull().default(0),
    codCollected: integer('cod_collected').notNull().default(0),
    revenue: integer('revenue').notNull().default(0),
    topZone: text('top_zone'),
    topZoneOrders: integer('top_zone_orders').notNull().default(0),
  },
  (table) => [
    uniqueIndex('merchant_daily_summaries_merchant_date_unique').on(
      table.merchantId,
      table.date,
    ),
  ],
);

export const parcelAttachments = pgTable(
  'parcel_attachments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    parcelId: uuid('parcel_id')
      .notNull()
      .references(() => parcels.id, { onDelete: 'cascade' }),
    merchantId: uuid('merchant_id')
      .notNull()
      .references(() => users.id),
    kind: text('kind').$type<AttachmentKind>().notNull(),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    bytes: integer('bytes').notNull(),
    secureUrl: text('secure_url').notNull(),
    publicId: text('public_id').notNull(),
    status: text('status').$type<AttachmentStatus>().notNull().default('QUEUED'),
    failureReason: text('failure_reason'),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('parcel_attachments_public_id_unique').on(table.publicId),
    index('parcel_attachments_parcel_id_idx').on(table.parcelId),
  ],
);

export const reportExports = pgTable(
  'report_exports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
  },
  (table) => [index('report_exports_user_created_idx').on(table.userId, table.createdAt)],
);

export type Parcel = typeof parcels.$inferSelect;
export type ParcelAttachment = typeof parcelAttachments.$inferSelect;
export type ReportExport = typeof reportExports.$inferSelect;
export type ParcelEvent = typeof parcelEvents.$inferSelect;
export type User = typeof users.$inferSelect;
export type Zone = typeof zones.$inferSelect;
export type MerchantDailySummary = typeof merchantDailySummaries.$inferSelect;
