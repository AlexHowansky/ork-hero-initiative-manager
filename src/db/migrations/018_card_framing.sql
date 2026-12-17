-- How a character's picture sits in its card.
--
-- A card's well is square and the picture is rarely so: it is shown cover-fit,
-- and something always decides which part of the overrun is kept. Until now
-- that was a single rule for every picture, top for a tall one and centre for a
-- wide one, which suits most portraits and frames some badly. These three
-- columns let the game master frame each picture by hand.
--
-- `card_focus_x` and `card_focus_y` are percentages, 0 to 100, used as both the
-- picture's `object-position` and the origin it is scaled about; `card_zoom` is
-- that scale, 1 to 3, on top of the cover fit. Scaling up about a point inside
-- the well can never uncover it, so any value in range is a valid framing.
--
-- On the character rather than the upload, so that every query that already
-- reads `c.*` carries it, and the copies of one NPC on the stage share it as
-- they share the picture. A new picture resets it (see the PATCH route): the
-- framing of one picture means nothing for the next.
--
-- The defaults, 50 / 0 / 1, are exactly the rule that applied before, so a
-- character filed before this looks the same until someone frames it.

ALTER TABLE characters ADD COLUMN card_focus_x REAL NOT NULL DEFAULT 50;
ALTER TABLE characters ADD COLUMN card_focus_y REAL NOT NULL DEFAULT 0;
ALTER TABLE characters ADD COLUMN card_zoom REAL NOT NULL DEFAULT 1;
