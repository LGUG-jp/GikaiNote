PRAGMA user_version = 2;
CREATE TABLE catalog(id INTEGER PRIMARY KEY,version INTEGER NOT NULL);
INSERT INTO catalog VALUES(1,1);
CREATE TABLE departments(id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE);
INSERT INTO departments VALUES(0,'担当課未定');
CREATE TABLE parties(id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE);
INSERT INTO parties VALUES(0,'未確認'),(1,'無所属');
CREATE TABLE members(id INTEGER PRIMARY KEY,name TEXT NOT NULL,party INTEGER NOT NULL REFERENCES parties,version INTEGER NOT NULL DEFAULT 1);
INSERT INTO members VALUES(0,'未確認',0,1);
CREATE TABLE terms(id INTEGER PRIMARY KEY,name TEXT UNIQUE NOT NULL,due TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1);
CREATE TABLE checks(term INTEGER REFERENCES terms,dept INTEGER REFERENCES departments,
 value TEXT NOT NULL DEFAULT '未確認',at TEXT,by TEXT,version INTEGER NOT NULL DEFAULT 1,PRIMARY KEY(term,dept));
CREATE TABLE meetings(id INTEGER PRIMARY KEY,term INTEGER REFERENCES terms,name TEXT NOT NULL,held TEXT NOT NULL,UNIQUE(term,name,held));
CREATE TABLE settings(id INTEGER PRIMARY KEY,cutoff TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1);
INSERT INTO settings VALUES(1,date('now','+9 hours'),1);

-- 1案件を一つの整合性単位として保存。検索・集計用の列と子表は同じトランザクションで再生成。
CREATE TABLE cases(
 id INTEGER PRIMARY KEY, version INTEGER NOT NULL DEFAULT 0, dept INTEGER REFERENCES departments,
 owner TEXT, dest INTEGER REFERENCES departments, status TEXT, nd TEXT,last TEXT,checked TEXT,
 stamp TEXT,near TEXT,late_at TEXT,waiting INTEGER,arrived INTEGER,draft INTEGER,
 public_text TEXT, private_text TEXT, body TEXT
);
CREATE INDEX case_dept ON cases(dept,status,near);
CREATE INDEX case_dest ON cases(dest);
CREATE TABLE statements(id INTEGER PRIMARY KEY, original TEXT NOT NULL);
CREATE TABLE links(cid INTEGER REFERENCES cases,sid INTEGER REFERENCES statements,seq INTEGER NOT NULL,
 meet INTEGER REFERENCES meetings, member INTEGER REFERENCES members, party INTEGER REFERENCES parties,verified INTEGER,
 words TEXT NOT NULL, PRIMARY KEY(cid,sid));
CREATE INDEX link_member ON links(member,cid);
CREATE INDEX link_party ON links(party,cid);
CREATE INDEX link_meet ON links(meet,cid);
CREATE TABLE requests(cid INTEGER REFERENCES cases, seq INTEGER,dept INTEGER REFERENCES departments,
 sender INTEGER REFERENCES departments,person TEXT,
 state TEXT NOT NULL,due TEXT NOT NULL,words TEXT NOT NULL,PRIMARY KEY(cid,seq));
CREATE INDEX received ON requests(dept,state,cid);
CREATE INDEX sent ON requests(sender,state,cid);
CREATE TABLE deadlines(cid INTEGER REFERENCES cases,due TEXT NOT NULL);
CREATE INDEX by_case ON deadlines(cid,due);
CREATE TABLE history(
 id INTEGER PRIMARY KEY,cid INTEGER REFERENCES cases, version INTEGER,at TEXT,performed TEXT,
 department TEXT,author TEXT,title TEXT,description TEXT,
 changed TEXT,snapshot TEXT, UNIQUE(cid,version)
);
CREATE TABLE handled(token TEXT,action TEXT,cid INTEGER,at TEXT,PRIMARY KEY(token));
CREATE TABLE audit(id INTEGER PRIMARY KEY, at TEXT,action TEXT,target TEXT,ok INTEGER);
CREATE INDEX audit_date ON audit(at);
