import { relations } from 'drizzle-orm';
import { integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const heatmapSnapshots = pgTable('heatmap_snapshots', {
  id: text('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  userId: integer('user_id').references(() => users.id),
  querySignature: text('query_signature').notNull(),
  paramsJson: text('params_json').notNull(),
  matrixJson: text('matrix_json').notNull(),
  takeawaysJson: text('takeaways_json').notNull(),
  sourceMode: text('source_mode').notNull().default('fixture'),
  sampleSize: integer('sample_size').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  snapshots: many(heatmapSnapshots),
}));

export const heatmapSnapshotsRelations = relations(heatmapSnapshots, ({ one }) => ({
  author: one(users, {
    fields: [heatmapSnapshots.userId],
    references: [users.id],
  }),
}));
