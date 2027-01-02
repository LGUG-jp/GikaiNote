PRAGMA user_version=3;
CREATE TABLE catalog(id INTEGER PRIMARY KEY, version INTEGER NOT NULL);
INSERT INTO catalog VALUES(1,1);
CREATE TABLE items(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 kind TEXT NOT NULL CHECK(kind IN ('dept','meet','who')),
 name TEXT NOT NULL, abbr TEXT NOT NULL, UNIQUE(kind,name)
);
CREATE TABLE cases(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 version INTEGER NOT NULL,
 created TEXT NOT NULL,
 body TEXT NOT NULL CHECK(json_valid(body))
);
CREATE TABLE events(
 cid INTEGER REFERENCES cases, version INTEGER,
 at TEXT NOT NULL, action TEXT NOT NULL, message TEXT NOT NULL,
 previous TEXT NOT NULL CHECK(json_valid(previous)),
 PRIMARY KEY(cid,version)
);
CREATE TABLE handled(token TEXT PRIMARY KEY, op TEXT, target INTEGER, at TEXT);
CREATE TABLE audit(at TEXT,action TEXT,target TEXT,ok INTEGER);
