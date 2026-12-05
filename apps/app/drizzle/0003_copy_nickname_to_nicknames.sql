-- Every existing nickname becomes the first (and only) item of nicknames.
UPDATE `person` SET `nicknames` = json_array(trim(`nickname`)) WHERE `nickname` IS NOT NULL AND trim(`nickname`) <> '';
