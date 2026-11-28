CREATE TABLE "ratings" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"mu" real NOT NULL,
	"sigma" real NOT NULL,
	"games" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ratings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "game_players" ADD COLUMN "resigned" boolean;--> statement-breakpoint
ALTER TABLE "game_players" ADD COLUMN "bingos" integer;--> statement-breakpoint
ALTER TABLE "game_players" ADD COLUMN "best_move" integer;--> statement-breakpoint
ALTER TABLE "game_players" ADD COLUMN "best_move_words" text;--> statement-breakpoint
ALTER TABLE "game_players" ADD COLUMN "longest_word" text;--> statement-breakpoint
ALTER TABLE "game_players" ADD COLUMN "words_played" integer;--> statement-breakpoint
ALTER TABLE "game_players" ADD COLUMN "rating_before" real;--> statement-breakpoint
ALTER TABLE "game_players" ADD COLUMN "rating_after" real;--> statement-breakpoint
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;