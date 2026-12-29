import { pgTable, uuid, text, numeric, integer, timestamp } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// --- App (Shared) ---
export const appCustomer = pgTable('app_customer', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// --- Shop ---
export const shopCategory = pgTable('shop_category', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const shopProduct = pgTable('shop_product', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  categoryId: uuid('category_id').references(() => shopCategory.id),
  price: numeric('price', { precision: 10, scale: 2 }).notNull().default('0'),
  stock: integer('stock').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const shopCustomer = pgTable('shop_customer', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const shopProductRelations = relations(shopProduct, ({ one }) => ({
  category: one(shopCategory, {
    fields: [shopProduct.categoryId],
    references: [shopCategory.id],
  }),
}));

export const shopCategoryRelations = relations(shopCategory, ({ many }) => ({
  products: many(shopProduct),
}));

// --- Ticket ---
export const ticketEvent = pgTable('ticket_event', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  venue: text('venue').notNull(),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const ticketSeat = pgTable('ticket_seat', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventId: uuid('event_id')
    .notNull()
    .references(() => ticketEvent.id, { onDelete: 'cascade' }),
  code: text('code').notNull(),
  price: numeric('price', { precision: 10, scale: 2 }).notNull(),
  status: text('status').notNull().default('available'),
  version: integer('version').notNull().default(1),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const ticketEventRelations = relations(ticketEvent, ({ many }) => ({
  seats: many(ticketSeat),
}));

export const ticketSeatRelations = relations(ticketSeat, ({ one }) => ({
  event: one(ticketEvent, {
    fields: [ticketSeat.eventId],
    references: [ticketEvent.id],
  }),
}));

// --- Auction ---
export const auctionItem = pgTable('auction_item', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull(),
  startingPrice: numeric('starting_price', { precision: 12, scale: 2 }).notNull(),
  currentPrice: numeric('current_price', { precision: 12, scale: 2 }).notNull(),
  highestBidderId: uuid('highest_bidder_id').references(() => appCustomer.id),
  status: text('status').notNull().default('open'),
  version: integer('version').notNull().default(1),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const auctionBid = pgTable('auction_bid', {
  id: uuid('id').primaryKey().defaultRandom(),
  itemId: uuid('item_id')
    .notNull()
    .references(() => auctionItem.id, { onDelete: 'cascade' }),
  customerId: uuid('customer_id')
    .notNull()
    .references(() => appCustomer.id),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const auctionItemRelations = relations(auctionItem, ({ one, many }) => ({
  highestBidder: one(appCustomer, {
    fields: [auctionItem.highestBidderId],
    references: [appCustomer.id],
  }),
  bids: many(auctionBid),
}));

export const auctionBidRelations = relations(auctionBid, ({ one }) => ({
  item: one(auctionItem, {
    fields: [auctionBid.itemId],
    references: [auctionItem.id],
  }),
  customer: one(appCustomer, {
    fields: [auctionBid.customerId],
    references: [appCustomer.id],
  }),
}));
