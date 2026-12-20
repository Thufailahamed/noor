"""Offline checks of the companion-specific migration against the inherited schema."""
import sqlite3
from pathlib import Path

base = Path(__file__).resolve().parents[1]
db = sqlite3.connect(':memory:')
db.execute('PRAGMA foreign_keys=ON')
for sql in sorted((base.parent/'database'/'migrations').glob('*.sql')):
    db.executescript(sql.read_text())
db.executescript((base/'configuration'/'companion.sql').read_text())
for user in ['editor','reviewer']:
    db.execute("INSERT INTO users(id,email,password_hash,created_at,updated_at) VALUES(?,?,?,0,0)",(user,user+'@example.invalid','x'))
db.execute("""INSERT INTO companion_reviews(item_id,version,category,status,source,content,submitted_by,updated_at)
 VALUES('example',1,'lesson','draft','test','{}','editor',1)""")
for clause in ["status='reviewed', reviewer_id='editor'","status='reviewed'","content='{}'","source=''"]:
    try:
        db.execute('UPDATE companion_reviews SET '+clause)
        raise AssertionError(clause)
    except sqlite3.IntegrityError:
        pass
db.execute("UPDATE companion_reviews SET status='reviewed',reviewer_id='reviewer'")
assert db.execute("SELECT COUNT(*) FROM companion_reviews WHERE status='reviewed'").fetchone()==(1,)
print('Companion review migration and constraints passed')
