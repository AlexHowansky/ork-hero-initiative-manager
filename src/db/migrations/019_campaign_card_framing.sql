-- How a campaign's picture sits in its card.
--
-- The same three columns 018 gave characters, with the same meaning and the
-- same defaults: a 0–100 focus used as both `object-position` and the scale's
-- origin, and a 1–3 zoom past the cover fit. 50 / 0 / 1 is the anchoring every
-- campaign card already had, so nothing changes until someone frames one.

ALTER TABLE campaigns ADD COLUMN card_focus_x REAL NOT NULL DEFAULT 50;
ALTER TABLE campaigns ADD COLUMN card_focus_y REAL NOT NULL DEFAULT 0;
ALTER TABLE campaigns ADD COLUMN card_zoom REAL NOT NULL DEFAULT 1;
