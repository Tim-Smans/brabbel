import { boolean, index, integer, jsonb, pgTable, primaryKey, real, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { authUsers } from "drizzle-orm/supabase";
import type { GameState } from "@/engine";
import type { SettingsInput } from "@/engine/settings";

/**
 * All tables have RLS enabled without policies: the browser (anon key) cannot
 * read or write them through the Supabase API. The Next.js server talks to
 * Postgres directly with Drizzle and enforces the rules itself.
 */

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const profiles = pgTable("profiles", {
  id: uuid("id")
    .primaryKey()
    .references(() => authUsers.id, { onDelete: "cascade" }),
  discordId: text("discord_id").unique(),
  username: text("username").notNull().unique(),
  displayName: text("display_name").notNull(),
  avatarUrl: text("avatar_url"),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

export type LobbyStatus = "open" | "started" | "closed";

export const lobbies = pgTable("lobbies", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Short invite code used in /lobby/<code>. */
  code: text("code").notNull().unique(),
  hostId: uuid("host_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  status: text("status").$type<LobbyStatus>().notNull().default("open"),
  settings: jsonb("settings").$type<SettingsInput>().notNull(),
  /** Bot player ids ("bot:normal:1"); bots have no profile. */
  bots: jsonb("bots").$type<string[]>().notNull().default([]),
  gameId: uuid("game_id"),
  createdAt: createdAt(),
}).enableRLS();

export const lobbyPlayers = pgTable(
  "lobby_players",
  {
    lobbyId: uuid("lobby_id")
      .notNull()
      .references(() => lobbies.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    ready: boolean("ready").notNull().default(false),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.lobbyId, t.userId] })],
).enableRLS();

export type GameRowStatus = "playing" | "ended";

export const games = pgTable(
  "games",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lobbyId: uuid("lobby_id").references(() => lobbies.id, { onDelete: "set null" }),
    /** Full engine state, including the bag and every rack. Never send this to a client. */
    state: jsonb("state").$type<GameState>().notNull(),
    /** Bumped on every change; clients use it to ignore stale updates. */
    version: integer("version").notNull().default(1),
    status: text("status").$type<GameRowStatus>().notNull().default("playing"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
  },
  (t) => [index("games_status_idx").on(t.status)],
).enableRLS();

export const gamePlayers = pgTable(
  "game_players",
  {
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    seat: integer("seat").notNull(),
    finalScore: integer("final_score"),
    rank: integer("rank"),
    // Filled in when the game ends (see lib/stats.ts):
    resigned: boolean("resigned"),
    bingos: integer("bingos"),
    bestMove: integer("best_move"),
    bestMoveWords: text("best_move_words"),
    longestWord: text("longest_word"),
    wordsPlayed: integer("words_played"),
    ratingBefore: real("rating_before"),
    ratingAfter: real("rating_after"),
  },
  (t) => [primaryKey({ columns: [t.gameId, t.userId] }), index("game_players_user_idx").on(t.userId)],
).enableRLS();

/** OpenSkill rating per player (mu/sigma). Display value: see lib/stats.ts displayRating(). */
export const ratings = pgTable("ratings", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => profiles.id, { onDelete: "cascade" }),
  mu: real("mu").notNull(),
  sigma: real("sigma").notNull(),
  games: integer("games").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

/** Words the group approved by vote. One shared book for everyone on this Brabbel instance. */
export const brabbelWords = pgTable("brabbel_words", {
  key: text("key").primaryKey(),
  display: text("display").notNull(),
  addedBy: uuid("added_by").references(() => profiles.id, { onDelete: "set null" }),
  gameId: uuid("game_id").references(() => games.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}).enableRLS();

/** Chat per lobby; the same conversation continues in the game started from it. */
export const chatMessages = pgTable(
  "chat_messages",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    lobbyId: uuid("lobby_id")
      .notNull()
      .references(() => lobbies.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("chat_messages_lobby_idx").on(t.lobbyId, t.id)],
).enableRLS();

export type FriendshipStatus = "pending" | "accepted";

/** One row per pair. `requesterId` sent the request. */
export const friendships = pgTable(
  "friendships",
  {
    requesterId: uuid("requester_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    addresseeId: uuid("addressee_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    status: text("status").$type<FriendshipStatus>().notNull().default("pending"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.requesterId, t.addresseeId] }), index("friendships_addressee_idx").on(t.addresseeId)],
).enableRLS();

/** Discord servers a player is in (refreshed at every login), used to find friends. */
export const userGuilds = pgTable(
  "user_guilds",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    guildId: text("guild_id").notNull(),
    name: text("name").notNull(),
    memberCount: integer("member_count"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.guildId] }), index("user_guilds_guild_idx").on(t.guildId)],
).enableRLS();

/**
 * "Don't pair us up": written when someone removes/declines a friend or hides
 * a suggestion, so Discord matching never brings them back.
 */
export const friendDismissals = pgTable(
  "friend_dismissals",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    otherId: uuid("other_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.otherId] })],
).enableRLS();

/** "Come play" invitations. Only shown while the lobby is open and the invite is recent. */
export const invites = pgTable(
  "invites",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    lobbyId: uuid("lobby_id")
      .notNull()
      .references(() => lobbies.id, { onDelete: "cascade" }),
    fromId: uuid("from_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    toId: uuid("to_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [index("invites_to_idx").on(t.toId)],
).enableRLS();

export type Profile = typeof profiles.$inferSelect;
export type Lobby = typeof lobbies.$inferSelect;
export type Game = typeof games.$inferSelect;
