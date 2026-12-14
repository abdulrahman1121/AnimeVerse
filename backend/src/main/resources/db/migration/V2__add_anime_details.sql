-- V2: extra columns the site needs for hero banners, detail pages and "trending" order.
-- All are nullable: AniList doesn't have every field for every show, and existing rows
-- stay valid until the next sync fills them in.

ALTER TABLE anime
    ADD COLUMN description      text,        -- plain-text synopsis (HTML stripped by the sync)
    ADD COLUMN banner_image_url text,        -- wide image for the hero carousel
    ADD COLUMN duration         smallint     CHECK (duration > 0),      -- minutes per episode
    ADD COLUMN studio           text,        -- main animation studio
    ADD COLUMN popularity       integer      CHECK (popularity >= 0);   -- AniList "users who track it"; drives "trending"
