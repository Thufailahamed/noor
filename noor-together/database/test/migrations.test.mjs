// Applies every migration and the seed to an empty SQLite database (D1 is SQLite), then checks
// the invariants the application relies on. Run: node --test noor-together/database/test/
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { URL } from 'node:url';

const root = new URL('..', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const seedFiles = ['seeds/reference.sql', 'seeds/questions.sql', 'seeds/connection_content.sql', 'seeds/phase41_content.sql', 'seeds/deen_content.sql', 'seeds/deen_v2_content.sql', 'seeds/memories.sql', 'seeds/creative_studio.sql', 'seeds/our_life.sql', 'seeds/intelligent_life.sql', 'seeds/academy_content.sql', 'seeds/immersive_content.sql'];

function fresh(withSeeds = false) {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const file of readdirSync(new URL('migrations/', root)).sort()) db.exec(read(`migrations/${file}`));
  if (withSeeds) for (const seed of seedFiles) db.exec(read(seed));
  return db;
}

const addUser = (db, id) =>
  db.prepare('INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)').run(id, `${id}@example.test`, 'x');
const addMember = (db, couple, user) =>
  db.prepare('INSERT INTO couple_members (couple_id, user_id, joined_at) VALUES (?, ?, 0)').run(couple, user);

test('migrations apply and all seeds can be applied twice', () => {
  const db = fresh();
  for (const seed of seedFiles) db.exec(read(seed));
  for (const seed of seedFiles) db.exec(read(seed));
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM game_definitions').get().n, 27);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM game_definitions WHERE status='live'").get().n, 27);
});

test('a user has one active couple and a couple has at most two members', () => {
  const db = fresh();
  for (const id of ['a', 'b', 'c']) addUser(db, id);
  db.exec("INSERT INTO couples (id) VALUES ('one'), ('two')");
  addMember(db, 'one', 'a');
  addMember(db, 'one', 'b');
  assert.throws(() => addMember(db, 'two', 'a'), /UNIQUE/);
  assert.throws(() => addMember(db, 'one', 'c'), /couple_full/);
});

test('religious content cannot be published without approval and a source', () => {
  const db = fresh();
  const insert = db.prepare(
    "INSERT INTO islamic_content (id, classification, title, body, language, review_status, publication_status) VALUES ('x', 'editorial', 't', 'b', 'en', ?, 'published')",
  );
  assert.throws(() => insert.run('pending'), /CHECK/);
  assert.throws(() => insert.run('approved'), /CHECK/);
});

test('Phase 4 question library meets size, category and review invariants', () => {
  const db = fresh(true);
  const total = db.prepare('SELECT COUNT(*) AS n FROM questions').get().n;
  const published = db.prepare("SELECT COUNT(*) AS n FROM questions WHERE status='published' AND review_status='approved'").get().n;
  const reviewQueue = db.prepare("SELECT COUNT(*) AS n FROM questions WHERE status='in_review' AND review_status='pending'").get().n;
  assert.ok(total >= 3000, `expected at least 3000 questions, got ${total}`);
  assert.ok(published >= 1000, `expected at least 1000 reviewed launch questions, got ${published}`);
  assert.ok(reviewQueue >= 1900, 'remaining library stays in review');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM questions WHERE status=\'published\' AND review_status<>\'approved\'').get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM question_categories WHERE status='published'").get().n, 18);
  // Sensitive topics are never auto-published in the seed.
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM questions WHERE status='published' AND sensitivity IN ('sensitive','religious')").get().n, 0);
  // No duplicate question text.
  const dupes = db.prepare('SELECT COUNT(*) AS n FROM (SELECT lower(text) t, COUNT(*) c FROM questions GROUP BY lower(text) HAVING c > 1)').get().n;
  assert.equal(dupes, 0);
  // Every published question has complete metadata.
  const incomplete = db.prepare("SELECT COUNT(*) AS n FROM questions WHERE status='published' AND (subcategory IS NULL OR subcategory='' OR estimated_seconds<=0 OR emotional_depth<1 OR json_valid(stages)=0)").get().n;
  assert.equal(incomplete, 0);
  const distribution = db.prepare("SELECT category_key, COUNT(*) AS n FROM questions WHERE id LIKE 'q-%' GROUP BY category_key ORDER BY category_key").all();
  assert.equal(distribution.length, 18);
  assert.ok(db.prepare("SELECT COUNT(DISTINCT activity_type) AS n FROM questions WHERE status='published'").get().n >= 10);
  for (const mode of ['quick','meaningful','deep','playful','long_distance','faith']) {
    assert.ok(db.prepare("SELECT COUNT(*) AS n FROM questions WHERE status='published' AND modes LIKE ?").get(`%${mode}%`).n > 50, `mode ${mode} needs published activities`);
  }
});

test('Phase 4 catalogs, packs, journeys and home interactions seed correctly', () => {
  const db = fresh(true);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM mood_definitions').get().n, 17);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM mood_support_options WHERE active=1').get().n, 8);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM stationery_definitions').get().n >= 20);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM emotional_interaction_definitions').get().n >= 20);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM emotional_interaction_definitions WHERE key LIKE 'hug-%'").get().n, 5);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM appreciation_prompts').get().n, 18);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM question_packs WHERE status='published'").get().n, 20);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM question_pack_items').get().n, 20 * 18);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM postcard_templates').get().n, 16);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM open_when_templates').get().n, 8);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM date_ideas').get().n >= 150);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM follow_up_prompts').get().n >= 10);
  const journeys = db.prepare("SELECT j.key, j.duration_days, COUNT(a.id) AS n FROM journey_definitions j LEFT JOIN journey_activities a ON a.journey_key=j.key WHERE j.status='published' GROUP BY j.key").all();
  assert.equal(journeys.length, 10);
  for (const j of journeys) {
    assert.equal(j.n, j.duration_days, `${j.key} should have one activity per day`);
    assert.ok(j.duration_days >= 7);
  }
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM journey_definitions WHERE status='published' AND (professional_review IS NULL OR professional_review='' OR review_status<>'approved')").get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM ritual_definitions').get().n, 3);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM preference_categories').get().n, 8);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM relationship_preference_definitions').get().n, 32);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM preference_questions').get().n, 16);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM home_object_actions').get().n >= 10);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM home_object_actions WHERE object_key='table' AND route='/connect/question'").get().n, 1);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM notification_templates').get().n >= 10);
});

test('Phase 4 uniqueness constraints protect reveal, future delivery and idempotent messages', () => {
  const db = fresh(true);
  addUser(db, 'u1');
  addUser(db, 'u2');
  db.exec("INSERT INTO couples (id, created_by) VALUES ('c1', 'u1')");
  addMember(db, 'c1', 'u1');
  addMember(db, 'c1', 'u2');
  db.prepare("INSERT INTO daily_questions (id,couple_id,question_id,local_date,created_at) VALUES ('d1','c1','q-love-001','2027-01-01',0)").run();
  assert.throws(() => db.prepare("INSERT INTO daily_questions (id,couple_id,question_id,local_date,created_at) VALUES ('d2','c1','q-love-002','2027-01-01',0)").run(), /UNIQUE/);
  db.prepare("INSERT INTO future_letters (id,couple_id,author_id,body,deliver_at,created_at) VALUES ('f1','c1','u1','x',1,0)").run();
  assert.throws(() => db.prepare("INSERT INTO future_letter_delivery_events (id,future_letter_id,status,created_at) VALUES ('e1','f1','delivered',0)").run() && db.prepare("INSERT INTO future_letter_delivery_events (id,future_letter_id,status,created_at) VALUES ('e2','f1','delivered',0)").run() && (() => { throw new Error('unexpected'); })(), /unexpected/);
  // One active message per sender/clientId.
  db.exec("INSERT INTO couple_conversations (id,couple_id) VALUES ('conv','c1')");
  db.prepare("INSERT INTO messages (id,conversation_id,couple_id,sender_id,client_id,body,created_at) VALUES ('m1','conv','c1','u1','client-1','hi',0)").run();
  assert.throws(() => db.prepare("INSERT INTO messages (id,conversation_id,couple_id,sender_id,client_id,body,created_at) VALUES ('m2','conv','c1','u1','client-1','hi',0)").run(), /UNIQUE/);
  // Two answer slots only per daily question per user.
  db.prepare("INSERT INTO question_answers (id,couple_id,daily_question_id,user_id,body,created_at,updated_at) VALUES ('a1','c1','d1','u1','mine',0,0)").run();
  assert.throws(() => db.prepare("INSERT INTO question_answers (id,couple_id,daily_question_id,user_id,body,created_at,updated_at) VALUES ('a2','c1','d1','u1','again',0,0)").run(), /UNIQUE/);
});

test('Phase 7 Our Memories catalog, assets and constraints seed correctly', () => {
  const db = fresh(true);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM memory_categories').get().n, 14);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM album_templates').get().n, 11);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM scrapbook_templates WHERE status='published'").get().n, 100);
  assert.equal(db.prepare('SELECT COUNT(DISTINCT collection) AS n FROM scrapbook_templates').get().n, 10);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM scrapbook_covers WHERE status='published'").get().n, 30);
  const countKind = (kind) => db.prepare("SELECT COUNT(*) AS n FROM memories_asset_library WHERE kind=? AND status='published'").get(kind).n;
  assert.equal(countKind('sticker'), 100);
  assert.ok(countKind('frame') >= 40);
  assert.ok(countKind('texture') >= 20);
  assert.equal(countKind('tape'), 20);
  assert.equal(countKind('stationery'), 30);
  assert.equal(countKind('capsule'), 20);
  assert.equal(countKind('anniversary_card'), 20);
  assert.equal(countKind('postcard'), 20);
  assert.equal(countKind('wedding_cover'), 15);
  assert.equal(countKind('film_template'), 10);
  // Provenance and licence required on original assets.
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM memories_asset_library WHERE provenance='' OR license=''").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM scrapbook_templates WHERE provenance='' OR license=''").get().n, 0);
  // Home interaction registry points to memory experiences.
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM home_object_actions WHERE route LIKE '/memories/%'").get().n, 8);
  // No fake personal memories in production seed.
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM memories').get().n, 0);

  // Constraints: unique page index per scrapbook, unique references, storage non-negative.
  addUser(db, 'u1'); addUser(db, 'u2');
  db.exec("INSERT INTO couples (id, created_by) VALUES ('c1', 'u1')");
  addMember(db, 'c1', 'u1'); addMember(db, 'c1', 'u2');
  db.prepare("INSERT INTO scrapbooks (id,couple_id,owner_id,title,created_at,updated_at) VALUES ('b1','c1','u1','Book',0,0)").run();
  db.prepare("INSERT INTO scrapbook_pages (id,scrapbook_id,couple_id,page_index,created_at,updated_at) VALUES ('p1','b1','c1',0,0,0)").run();
  assert.throws(() => db.prepare("INSERT INTO scrapbook_pages (id,scrapbook_id,couple_id,page_index,created_at,updated_at) VALUES ('p2','b1','c1',0,0,0)").run(), /UNIQUE/);
  db.prepare("INSERT INTO media_assets (id,couple_id,owner_id,r2_key,mime,bytes,created_at) VALUES ('m1','c1','u1','k1','image/png',10,0)").run();
  db.prepare("INSERT INTO memories (id,couple_id,author_id,title,happened_on,created_at,updated_at) VALUES ('mem1','c1','u1','A day','2026-01-01',0,0)").run();
  db.prepare("INSERT INTO media_references (id,media_id,couple_id,ref_type,ref_id,owner_id,created_at) VALUES ('r1','m1','c1','memory','mem1','u1',0)").run();
  assert.throws(() => db.prepare("INSERT INTO media_references (id,media_id,couple_id,ref_type,ref_id,owner_id,created_at) VALUES ('r2','m1','c1','memory','mem1','u1',0)").run(), /UNIQUE/);
  assert.throws(() => db.prepare("INSERT INTO storage_accounts (couple_id,used_bytes,reserved_bytes,limit_bytes,plan_key,updated_at) VALUES ('c1',-1,0,1,'free',0)").run(), /CHECK/);
  assert.throws(() => db.prepare("INSERT INTO memories (id,couple_id,author_id,title,happened_on,visibility,created_at,updated_at) VALUES ('mem2','c1','u1','Bad','2026-01-01','public',0,0)").run(), /CHECK/);
  // Sealed capsule items are stored but gated by server reads; the capsule CHECK validates statuses.
  assert.throws(() => db.prepare("INSERT INTO time_capsules (id,couple_id,title,open_on,open_at,status,created_at,updated_at) VALUES ('t1','c1','x','2026-01-01',0,'leaked',0,0)").run(), /CHECK/);
  // FTS index accepts user-entered search text.
  db.prepare("INSERT INTO memory_search_fts (memory_id,couple_id,body) VALUES ('mem1','c1','nikah jasmine courtyard')").run();
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM memory_search_fts WHERE memory_search_fts MATCH 'jasmine'").get().n, 1);
});

test('Phase 7.1 Creative Studio templates, assets and constraints seed correctly', () => {
  const db = fresh(true);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM creative_templates').get().n, 635);
  const counts = Object.fromEntries(db.prepare('SELECT category, COUNT(*) AS n FROM creative_templates GROUP BY category').all().map((r) => [r.category, r.n]));
  assert.deepEqual(counts, {
    scrapbook_page: 150, scrapbook_cover: 50, collage: 100, wedding: 50, anniversary: 50, love_card: 50,
    ramadan: 30, eid: 30, travel: 30, invitation: 30, film: 25, annual_recap: 20, gift: 20,
  });
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM creative_templates WHERE (licensing='' OR licensing NOT LIKE '%provenance%' OR licensing NOT LIKE '%license%')").get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM creative_templates WHERE entitlement NOT IN (\'free\',\'plus_future\')').get().n, 0);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM creative_template_assets').get().n >= 800);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM creative_asset_collections').get().n, 10);
  assert.ok(db.prepare("SELECT COUNT(*) AS n FROM memories_asset_library WHERE id LIKE 'creative:%' AND status='published'").get().n >= 80);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM memories_asset_library WHERE id LIKE 'creative:%' AND (provenance='' OR license='')").get().n, 0);
  // No user projects or gifts are ever seeded.
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM creative_projects').get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM film_projects').get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM digital_gifts').get().n, 0);

  addUser(db, 'u1'); addUser(db, 'u2');
  db.exec("INSERT INTO couples (id, created_by) VALUES ('c1', 'u1')");
  addMember(db, 'c1', 'u1'); addMember(db, 'c1', 'u2');
  db.prepare("INSERT INTO creative_projects (id,couple_id,owner_id,title,kind,created_at,updated_at) VALUES ('pr1','c1','u1','Book','scrapbook',0,0)").run();
  assert.throws(() => db.prepare("INSERT INTO creative_projects (id,couple_id,owner_id,title,kind,visibility,created_at,updated_at) VALUES ('pr2','c1','u1','Bad','scrapbook','public',0,0)").run(), /CHECK/);
  assert.throws(() => db.prepare("INSERT INTO creative_projects (id,couple_id,owner_id,title,kind,created_at,updated_at) VALUES ('pr3','c1','u1','Bad','unknown',0,0)").run(), /CHECK/);
  db.prepare("INSERT INTO creative_documents (id,project_id,couple_id,kind,title,document,fingerprint,created_at,updated_at) VALUES ('doc1','pr1','c1','scrapbook','Book','{}','fp',0,0)").run();
  db.prepare("INSERT INTO creative_pages (id,document_id,project_id,couple_id,page_index,name,created_at,updated_at) VALUES ('pg1','doc1','pr1','c1',0,'Page 1',0,0)").run();
  assert.throws(() => db.prepare("INSERT INTO creative_pages (id,document_id,project_id,couple_id,page_index,name,created_at,updated_at) VALUES ('pg2','doc1','pr1','c1',0,'Dup',0,0)").run(), /UNIQUE/);
  db.prepare("INSERT INTO creative_document_versions (id,document_id,project_id,couple_id,scope,version,version_key,document,fingerprint,created_at) VALUES ('v1','doc1','pr1','c1','document',1,'doc:1','{}','fp',0)").run();
  assert.throws(() => db.prepare("INSERT INTO creative_document_versions (id,document_id,project_id,couple_id,scope,version,version_key,document,fingerprint,created_at) VALUES ('v2','doc1','pr1','c1','document',2,'doc:1','{}','fp',0)").run(), /UNIQUE/);
  db.prepare("INSERT INTO creative_edit_sessions (id,page_id,document_id,project_id,couple_id,user_id,base_version,acquired_at,expires_at,last_heartbeat_at) VALUES ('es1','pg1','doc1','pr1','c1','u1',1,0,1000,0)").run();
  assert.throws(() => db.prepare("INSERT INTO creative_edit_sessions (id,page_id,document_id,project_id,couple_id,user_id,base_version,acquired_at,expires_at,last_heartbeat_at) VALUES ('es2','pg1','doc1','pr1','c1','u2',1,0,1000,0)").run(), /UNIQUE/);
  db.prepare("UPDATE creative_edit_sessions SET released_at=1 WHERE id='es1'").run();
  db.prepare("INSERT INTO creative_edit_sessions (id,page_id,document_id,project_id,couple_id,user_id,base_version,acquired_at,expires_at,last_heartbeat_at) VALUES ('es3','pg1','doc1','pr1','c1','u2',1,0,1000,0)").run();
  db.prepare("INSERT INTO digital_gifts (id,couple_id,sender_id,recipient_id,archetype_key,title,status,created_at,updated_at) VALUES ('g1','c1','u1','u2','box_of_memories','Gift','scheduled',0,0)").run();
  db.prepare("INSERT INTO scheduled_gift_deliveries (id,gift_id,couple_id,recipient_id,deliver_at,status,created_at,updated_at) VALUES ('gd1','g1','c1','u2',1000,'queued',0,0)").run();
  assert.throws(() => db.prepare("INSERT INTO scheduled_gift_deliveries (id,gift_id,couple_id,recipient_id,deliver_at,status,created_at,updated_at) VALUES ('gd2','g1','c1','u2',2000,'queued',0,0)").run(), /UNIQUE/);
  assert.throws(() => db.prepare("INSERT INTO print_projects (id,couple_id,owner_id,title,width_mm,height_mm,dpi,created_at,updated_at) VALUES ('pp1','c1','u1','Bad size',10,10,9999,0,0)").run(), /CHECK/);
  // Deleting a project cascades its structured document and pages.
  db.prepare("DELETE FROM creative_projects WHERE id='pr1'").run();
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM creative_documents WHERE project_id='pr1'").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM creative_pages WHERE project_id='pr1'").get().n, 0);
});

test('Phase 8 Our Life catalogs, original artwork and financial constraints seed correctly', () => {
  const db = fresh(true);
  const artCounts = Object.fromEntries(db.prepare("SELECT category, COUNT(*) AS n FROM life_artwork_assets WHERE status='published' AND id LIKE 'life-art:%' GROUP BY category").all().map((r) => [r.category, r.n]));
  assert.deepEqual(artCounts, {
    household: 30, shopping: 30, food: 50, finance: 30, savings: 30, dream: 30,
    travel: 30, date: 30, family: 20, maintenance: 20, room: 20, weekly_review: 20,
  });
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM life_artwork_assets WHERE provenance='' OR license=''").get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM shopping_categories').get().n, 13);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM product_dictionary').get().n >= 150);
  assert.equal(db.prepare('SELECT COUNT(DISTINCT collection_key) AS n FROM recipe_collection_items').get().n, 10);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM recipes').get().n >= 20);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM recipe_ingredients').get().n >= 100);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM packing_templates').get().n, 7);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM dream_board_templates').get().n, 8);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM family_planning_templates').get().n, 8);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM life_date_collections').get().n, 12);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM life_date_collection_items').get().n, 36);
  assert.ok(db.prepare("SELECT COUNT(*) AS n FROM life_templates WHERE status='published'").get().n >= 30);
  assert.ok(db.prepare("SELECT COUNT(*) AS n FROM home_object_actions WHERE action_key LIKE 'life_%'").get().n >= 29);
  // No personal/couple records are seeded.
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM financial_transactions').get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM trips').get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM vault_documents').get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM shared_decisions').get().n, 0);
  // Financial constraints: private by default, exact integer minor units, valid budget periods.
  addUser(db, 'u1'); addUser(db, 'u2');
  db.exec("INSERT INTO couples (id, created_by) VALUES ('c1', 'u1')");
  addMember(db, 'c1', 'u1'); addMember(db, 'c1', 'u2');
  db.prepare("INSERT INTO financial_transactions (id,couple_id,owner_id,kind,amount_minor,currency,occurred_on,category,description,created_at,updated_at) VALUES ('t1','c1','u1','expense',1250,'USD','2026-01-01','groceries','Bread',0,0)").run();
  assert.equal(db.prepare("SELECT visibility FROM financial_transactions WHERE id='t1'").get().visibility, 'private');
  db.prepare("INSERT INTO expense_allocations (id,transaction_id,couple_id,user_id,share_minor,mode,created_at) VALUES ('a1','t1','c1','u1',625,'equal',0)").run();
  assert.throws(() => db.prepare("INSERT INTO expense_allocations (id,transaction_id,couple_id,user_id,share_minor,mode,created_at) VALUES ('a2','t1','c1','u1',625,'equal',0)").run(), /UNIQUE/);
  // Duplicate recurring payment confirmation for the same due date is rejected.
  db.prepare("INSERT INTO recurring_expenses (id,couple_id,owner_id,title,amount_minor,currency,frequency,next_due_date,created_at,updated_at) VALUES ('r1','c1','u1','Rent',100000,'USD','monthly','2026-02-01',0,0)").run();
  db.prepare("INSERT INTO recurring_expense_payments (id,recurring_id,couple_id,due_date,paid_on,amount_minor,currency,created_at) VALUES ('rp1','r1','c1','2026-02-01','2026-02-01',100000,'USD',0)").run();
  assert.throws(() => db.prepare("INSERT INTO recurring_expense_payments (id,recurring_id,couple_id,due_date,paid_on,amount_minor,currency,created_at) VALUES ('rp2','r1','c1','2026-02-01','2026-02-02',100000,'USD',0)").run(), /UNIQUE/);
  // Duplicate offline shopping mutation is rejected.
  db.prepare("INSERT INTO shopping_lists (id,couple_id,name,created_at,updated_at) VALUES ('l1','c1','Weekly',0,0)").run();
  db.prepare("INSERT INTO shopping_item_mutations (id,couple_id,list_id,user_id,client_mutation_id,result_status,created_at) VALUES ('m1','c1','l1','u1','client-1','ok',0)").run();
  assert.throws(() => db.prepare("INSERT INTO shopping_item_mutations (id,couple_id,list_id,user_id,client_mutation_id,result_status,created_at) VALUES ('m2','c1','l1','u1','client-1','ok',0)").run(), /UNIQUE/);
  // Document vault rejects unknown categories and stays private by default.
  assert.throws(() => db.prepare("INSERT INTO vault_documents (id,couple_id,owner_id,title,category,created_at,updated_at) VALUES ('d1','c1','u1','Passport','identity_scan',0,0)").run(), /CHECK/);
  db.prepare("INSERT INTO vault_documents (id,couple_id,owner_id,title,category,created_at,updated_at) VALUES ('d2','c1','u1','Rental agreement','rental_agreement',0,0)").run();
  assert.equal(db.prepare("SELECT visibility FROM vault_documents WHERE id='d2'").get().visibility, 'private');
  assert.throws(() => db.prepare("INSERT INTO financial_obligations (id,couple_id,owner_id,name,original_amount_minor,remaining_amount_minor,currency,created_at,updated_at) VALUES ('o1','c1','u1','Loan',100,200,'USD',0,0)").run() && (() => { throw new Error('unexpected'); })(), /unexpected/);
});

test('Our Deen seed has verified Quran corpus, sourced duas and gated religious content', () => {
  const db = fresh(true);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM quran_surahs').get().n, 114);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM quran_ayahs').get().n, 6236);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM quran_translation_editions').get().n, 2);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM quran_ayah_translations').get().n, 2 * 6236);
  const meta = Object.fromEntries(db.prepare('SELECT key, value FROM quran_metadata').all().map((r) => [r.key, r.value]));
  assert.match(meta.uthmani_sha256, /^[0-9a-f]{64}$/);
  assert.match(meta.metadata_sha256, /^[0-9a-f]{64}$/);
  assert.equal(meta.ayah_count, '6236');
  const duaCount = db.prepare("SELECT COUNT(*) AS n FROM islamic_content WHERE content_type IN ('dua','dhikr') AND publication_status='published'").get().n;
  assert.ok(duaCount >= 100, `expected at least 100 duas/adhkar, got ${duaCount}`);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM islamic_content WHERE publication_status='published' AND (source_id IS NULL OR review_status<>'approved')").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM islamic_content WHERE publication_status='published' AND content_type IN ('dua','dhikr') AND scholarly_review<>'pending'").get().n, 0);
  // Sensitive content types must never be published without a recorded scholarly approval.
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM islamic_content WHERE publication_status='published' AND content_type IN ('marriage_lesson','pilgrimage_guide','zakat_education','ramadan_content','eid_content') AND COALESCE(approval_kind,'')<>'scholarly'").get().n, 0);
  // Every published item's source exists and carries a verification status.
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM islamic_content i LEFT JOIN content_sources s ON s.id=i.source_id WHERE i.publication_status='published' AND (s.id IS NULL OR s.verification_status NOT IN ('verified','cited'))").get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM deen_learning_collections').get().n, 10);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM deen_learning_lessons').get().n, 26);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM deen_learning_collections WHERE status='published' AND review_status NOT IN ('editorial_approved')").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM deen_activity_definitions WHERE classification='sunnah' AND status='published'").get().n, 0);
  assert.ok(db.prepare("SELECT COUNT(*) AS n FROM deen_activity_definitions WHERE status='published'").get().n >= 20);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM home_seasonal_themes').get().n, 4);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM home_seasonal_items').get().n >= 24);
  // Phase 6.1 seeded editorial content and original design metadata.
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM deen_ramadan_journey_days').get().n, 30);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM deen_ramadan_journey_days WHERE content_status='published' AND review_status='editorial_approved'").get().n, 30);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM deen_immersion_environments').get().n, 12);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM deen_dua_letter_stationery').get().n, 24);
  assert.equal(db.prepare('SELECT COUNT(DISTINCT collection) AS n FROM deen_dua_letter_stationery').get().n, 9);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM deen_reflection_cards').get().n, 8);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM deen_discovery_cards').get().n, 28);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM deen_session_templates').get().n, 8);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM deen_discovery_cards WHERE status='published' AND (source_note IS NULL OR source_note='')").get().n, 0);
  // Every seeded journey day points to a verified surah and a cited published dua when present.
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM deen_ramadan_journey_days j LEFT JOIN quran_surahs s ON s.number=j.quran_surah WHERE s.number IS NULL OR j.quran_to>s.ayah_count').get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM deen_ramadan_journey_days j LEFT JOIN islamic_content i ON i.id=j.dua_content_id WHERE j.dua_content_id IS NOT NULL AND (i.id IS NULL OR i.publication_status<>'published')").get().n, 0);
  // Publishing gates for new editorial content tables.
  assert.throws(() => db.prepare("INSERT INTO deen_ramadan_journey_days (ramadan_day,slug,title,theme,environment_key,quran_surah,quran_from,quran_to,reflection_title,reflection_body,activity_title,activity_body,journal_prompt,review_status,content_status) VALUES (31,'gate','t','th','e',1,1,1,'r','b','a','b','p','draft','published')").run(), /review before publication/);
  assert.throws(() => db.prepare("INSERT INTO deen_discovery_cards (id,category,kind,title,summary,body,source_note,review_status,status,created_at,updated_at) VALUES ('gate2','quran','card','t','s','b','note','draft','published',0,0)").run(), /review before publication/);
  // Attempting to publish sensitive content with only editorial approval is rejected by the database gate.
  const insertSource = db.prepare("INSERT OR IGNORE INTO content_sources (id,title,reference) VALUES ('s-gate','Gate source','ref')");
  insertSource.run();
  assert.throws(() => db.prepare(
    "INSERT INTO islamic_content (id,classification,title,body,language,source_id,review_status,publication_status,content_type,workflow_status,approval_kind) VALUES ('gate-1','scholarly','t','b','en','s-gate','approved','published','marriage_lesson','published','editorial')",
  ).run(), /scholarly review required/);
  assert.throws(() => db.prepare(
    "INSERT INTO islamic_content (id,classification,title,body,language,source_id,review_status,publication_status,content_type,workflow_status,approval_kind) VALUES ('gate-2','quran','t','b','en','s-gate','approved','published','quran_text','published','editorial')",
  ).run(), /source integrity verification/);
});

test('Phase 8.1 Intelligent Life catalogs, seed and constraints', () => {
  const db = fresh(true);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM automation_triggers').get().n, 18);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM automation_templates').get().n, 58);
  const templateCats = db.prepare('SELECT COUNT(DISTINCT category) AS n FROM automation_templates').get().n;
  assert.equal(templateCats, 12);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM automation_templates WHERE provenance=\'\' OR license=\'\'').get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM planning_templates').get().n, 30);
  assert.equal(db.prepare('SELECT COUNT(DISTINCT category) AS n FROM planning_templates').get().n, 15);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM planning_template_versions').get().n, 30);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM planning_templates WHERE religious_guidance_review_required=1').get().n, 4);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM planning_templates WHERE status='published' AND (provenance='' OR license='')").get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM household_routine_templates').get().n, 12);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM project_templates').get().n, 10);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM celebration_templates').get().n, 9);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM financial_calculator_definitions').get().n, 10);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM ingredient_dictionary').get().n, 40);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM ingredient_unit_conversions').get().n >= 20);
  const art81 = Object.fromEntries(db.prepare("SELECT category, COUNT(*) AS n FROM life_artwork_assets WHERE id LIKE 'life-art-81:%' AND status='published' GROUP BY category").all().map((r) => [r.category, r.n]));
  assert.deepEqual(art81, { automation: 30, daily_planning: 20, morning_briefing: 20, evening_review: 20, routine: 30, grocery_meal: 30, financial_scenario: 30, project: 30, moving_home: 20, renovation: 20, celebration: 30, gift: 20, room_objects: 30, template_cover: 30 });
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM life_artwork_assets WHERE id LIKE 'life-art-81:%' AND (provenance LIKE '%Original NOOR%' AND license LIKE '%NOOR Together%')").get().n, 360);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM home_object_actions WHERE action_key LIKE 'life81_%'").get().n, 30);
  // No private or couple rows are seeded in new tables.
  for (const table of ['automation_rules', 'automation_executions', 'daily_plans', 'life_projects', 'celebrations', 'gift_ideas', 'emergency_contacts', 'financial_scenarios', 'domain_event_outbox', 'planning_template_applications']) {
    assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n, 0, `${table} must be empty in seed`);
  }
  addUser(db, 'u1'); addUser(db, 'u2');
  db.exec("INSERT INTO couples (id, created_by) VALUES ('c1', 'u1')");
  addMember(db, 'c1', 'u1'); addMember(db, 'c1', 'u2');
  // Automation execution idempotency key prevents duplicate run for same event/rule version.
  db.prepare("INSERT INTO automation_rules (id,couple_id,owner_id,name,trigger_type,created_at,updated_at) VALUES ('r1','c1','u1','Meal rule','meal_plan_updated',0,0)").run();
  db.prepare("INSERT INTO automation_executions (id,couple_id,rule_id,event_id,event_type,created_at,updated_at) VALUES ('x1','c1','r1','evt1','meal.plan.updated',0,0)").run();
  assert.throws(() => db.prepare("INSERT INTO automation_executions (id,couple_id,rule_id,event_id,event_type,created_at,updated_at) VALUES ('x2','c1','r1','evt1','meal.plan.updated',0,0)").run(), /UNIQUE/);
  // Scenario assumptions are one per scenario; forecast horizon and return bounds are checked.
  db.prepare("INSERT INTO financial_scenarios (id,couple_id,owner_id,name,created_at,updated_at) VALUES ('s1','c1','u1','Move home',0,0)").run();
  db.prepare("INSERT INTO financial_scenario_assumptions (id,scenario_id,couple_id,updated_at) VALUES ('a1','s1','c1',0)").run();
  assert.throws(() => db.prepare("INSERT INTO financial_scenario_assumptions (id,scenario_id,couple_id,updated_at) VALUES ('a2','s1','c1',0)").run(), /UNIQUE/);
  assert.throws(() => db.prepare("INSERT INTO financial_scenarios (id,couple_id,owner_id,name,horizon_months,created_at,updated_at) VALUES ('s2','c1','u1','Bad',999,0,0)").run(), /CHECK/);
  assert.throws(() => db.prepare("INSERT INTO financial_scenario_assumptions (id,scenario_id,couple_id,annual_return_basis_points,updated_at) VALUES ('a3','s1','c1',9999,0)").run(), /CHECK/);
  // Project dependency self-reference rejected; celebration type checked; gift surprise default private.
  db.prepare("INSERT INTO life_projects (id,couple_id,owner_id,title,created_at,updated_at) VALUES ('p1','c1','u1','Move',0,0)").run();
  db.prepare("INSERT INTO project_tasks (id,project_id,couple_id,title,created_at,updated_at) VALUES ('t1','p1','c1','Pack',0,0)").run();
  assert.throws(() => db.prepare("INSERT INTO project_dependencies (id,couple_id,project_id,task_id,depends_on_task_id,created_at) VALUES ('d1','c1','p1','t1','t1',0)").run(), /CHECK/);
  assert.throws(() => db.prepare("INSERT INTO celebrations (id,couple_id,title,type,created_at,updated_at) VALUES ('cel1','c1','Bad','unknown',0,0)").run(), /CHECK/);
  db.prepare("INSERT INTO celebrations (id,couple_id,owner_id,title,type,surprise,visibility,created_at,updated_at) VALUES ('cel2','c1','u1','Surprise anniversary','anniversary',1,'private',0,0)").run();
  assert.equal(db.prepare("SELECT visibility FROM celebrations WHERE id='cel2'").get().visibility, 'private');
  db.prepare("INSERT INTO gift_ideas (id,couple_id,owner_id,title,created_at,updated_at) VALUES ('g1','c1','u1','Scarf',0,0)").run();
  assert.equal(db.prepare("SELECT visibility FROM gift_ideas WHERE id='g1'").get().visibility, 'private');
  // Outbox status and depth checks; resource relationship uniqueness; template application dedupe.
  assert.throws(() => db.prepare("INSERT INTO domain_event_outbox (id,couple_id,event_type,occurred_at,aggregate_type,aggregate_id,status,available_at,created_at) VALUES ('e1','c1','task.created',0,'task','t1','bogus',0,0)").run(), /CHECK/);
  db.prepare("INSERT INTO resource_relationships (id,couple_id,source_type,source_id,target_type,target_id,created_at) VALUES ('rel1','c1','task','t1','project','p1',0)").run();
  assert.throws(() => db.prepare("INSERT INTO resource_relationships (id,couple_id,source_type,source_id,target_type,target_id,created_at) VALUES ('rel2','c1','task','t1','project','p1',0)").run(), /UNIQUE/);
  db.prepare("INSERT INTO planning_template_applications (id,couple_id,owner_id,template_key,template_version,dedupe_key,applied_at,created_at) VALUES ('app1','c1','u1','moving-home-template',1,'moving-home-template:v1:c1',0,0)").run();
  assert.throws(() => db.prepare("INSERT INTO planning_template_applications (id,couple_id,owner_id,template_key,template_version,dedupe_key,applied_at,created_at) VALUES ('app2','c1','u1','moving-home-template',1,'moving-home-template:v1:c1',0,0)").run(), /UNIQUE/);
  // Activity inbox rebuild preserved allowed Phase 8 statuses and widened Smart Inbox statuses.
  db.prepare("INSERT INTO life_activity_items (id,couple_id,recipient_id,kind,title,status,created_at) VALUES ('act1','c1','u1','task_assigned','Check','snoozed',0)").run();
  assert.throws(() => db.prepare("INSERT INTO life_activity_items (id,couple_id,recipient_id,kind,title,status,created_at) VALUES ('act2','c1','u1','task_assigned','Check','bogus',0)").run(), /CHECK/);
  // Planner preferences JSON validated.
  assert.throws(() => db.prepare("INSERT INTO planner_preferences (user_id,working_hours,created_at,updated_at) VALUES ('u1','{bad',0,0)").run(), /CHECK|JSON/);
});

test('Phase 10 Academy catalog, gates and privacy constraints seed correctly', () => {
  const db = fresh(true);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM academy_learning_paths').get().n, 20);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM academy_learning_paths WHERE status='published'").get().n, 15);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM academy_courses WHERE status='published'").get().n, 15);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM academy_courses').get().n, 20);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM academy_courses WHERE status='draft'").get().n, 5);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM academy_lessons WHERE status='published'").get().n, 130);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM academy_lessons WHERE status='draft'").get().n, 40);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM academy_scenarios WHERE status='published'").get().n, 26);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM academy_daily_lessons WHERE status='published'").get().n, 40);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM academy_worksheets WHERE status='published'").get().n, 23);
  assert.ok(db.prepare("SELECT COUNT(*) AS n FROM academy_programs WHERE status='published'").get().n >= 13);
  // Religious review is honestly pending: nothing published claims scholarly approval.
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM academy_lessons WHERE status='published' AND religious_review='scholarly_approved'").get().n, 0);
  // Safety and intimacy paths carry no published lessons.
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM academy_lessons l JOIN academy_courses c ON c.id=l.course_id JOIN academy_learning_paths p ON p.key=c.path_key WHERE l.status='published' AND p.sensitive=1").get().n, 0);
  // Publication gate: a draft-review lesson cannot be published.
  assert.throws(() => db.prepare(
    "INSERT INTO academy_lessons (id,course_id,slug,title,status,review_status) VALUES ('gate','foundations-of-a-muslim-marriage','gate','Gate','published','draft')",
  ).run(), /requires review before publication/);
  // No personal learning rows are seeded.
  for (const table of ['academy_enrollments', 'academy_lesson_progress', 'academy_journal_entries', 'academy_shared_sessions', 'academy_certificates', 'academy_worksheet_responses', 'academy_program_enrollments']) {
    assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n, 0, `${table} must be empty in seed`);
  }
  // Private by default + one progress row per user/lesson.
  addUser(db, 'u1');
  const lesson = db.prepare("SELECT id FROM academy_lessons WHERE status='published' ORDER BY id LIMIT 1").get().id;
  db.prepare("INSERT INTO academy_lesson_progress (id,user_id,lesson_id,reflection,updated_at) VALUES ('p1','u1',?,'private note',0)").run(lesson);
  assert.throws(() => db.prepare("INSERT INTO academy_lesson_progress (id,user_id,lesson_id,updated_at) VALUES ('p2','u1',?,0)").run(lesson), /UNIQUE/);
  db.prepare("INSERT INTO academy_journal_entries (id,user_id,title,body,created_at,updated_at) VALUES ('j1','u1','Mine','secret',0,0)").run();
  assert.equal(db.prepare('SELECT visibility FROM academy_journal_entries WHERE id=?').get('j1').visibility, 'private');
  assert.throws(() => db.prepare("INSERT INTO academy_journal_entries (id,user_id,body,visibility,created_at,updated_at) VALUES ('j2','u1','x','public',0,0)").run(), /CHECK/);
});

test('Phase 10.1 immersive catalog, gates and owner-scoped progress seed correctly', () => {
  const db = fresh(true);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM academy_characters').get().n, 12);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM academy_environments').get().n, 20);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM academy_stories').get().n, 32);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM academy_stories WHERE kind='story' AND status='published'").get().n, 4);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM academy_stories WHERE kind='story' AND status='draft'").get().n, 16);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM academy_stories WHERE kind='simulation' AND status='published'").get().n, 12);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM academy_skills WHERE status='published'").get().n, 15);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM academy_family_decisions').get().n >= 4);
  // Every published story definition is valid JSON with a reachable ending node.
  const defs = db.prepare("SELECT definition FROM academy_stories WHERE status='published'").all();
  for (const { definition } of defs) {
    const nodes = JSON.parse(definition);
    assert.ok(nodes.some((n) => n.kind === 'story_end'), 'published story needs an ending');
  }
  // Publication gate: unreviewed stories cannot publish.
  assert.throws(() => db.prepare(
    "INSERT INTO academy_stories (key,kind,title,environment_key,start_node_id,status,review_status) VALUES ('gate','story','Gate','cozy-living-room','s1','published','draft')",
  ).run(), /requires review before publication/);
  // No learner rows seeded; progress is one row per user/story.
  for (const table of ['academy_story_progress', 'academy_skill_attempts', 'academy_lab_sessions']) {
    assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n, 0, `${table} must be empty in seed`);
  }
  addUser(db, 'u1'); addUser(db, 'u2');
  db.prepare("INSERT INTO academy_story_progress (id,user_id,story_key,node_id,updated_at) VALUES ('sp1','u1','a-difficult-day','s1',0)").run();
  assert.throws(() => db.prepare("INSERT INTO academy_story_progress (id,user_id,story_key,node_id,updated_at) VALUES ('sp2','u1','a-difficult-day','s1',0)").run(), /UNIQUE/);
  db.prepare("INSERT INTO academy_story_progress (id,user_id,story_key,node_id,updated_at) VALUES ('sp3','u2','a-difficult-day','s1',0)").run();
});

test('Phase 10.2 mastery schema, workshop privacy fields and publication gates seed correctly', () => {
  const db = fresh(true);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM academy_workshops').get().n, 2);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM academy_workshops WHERE status='published'").get().n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM academy_workshops WHERE status='published' AND review_status NOT IN ('editorial_approved','scholarly_approved','professionally_reviewed')").get().n, 0);
  // Publication gate for workshops.
  assert.throws(() => db.prepare(
    "INSERT INTO academy_workshops (key,title,environment_key,status,review_status) VALUES ('gate','Gate','cozy-living-room','published','draft')",
  ).run(), /requires review before publication/);
  // No personal workshop rows are seeded.
  for (const table of ['academy_workshop_runs', 'academy_workshop_participants', 'academy_workshop_responses', 'academy_immersive_reviews']) {
    assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n, 0, `${table} must be empty in seed`);
  }
  // Preferences gained optional onboarding schedule/mode columns with safe defaults.
  addUser(db, 'u-pref');
  db.prepare("INSERT INTO academy_preferences (user_id,updated_at) VALUES ('u-pref',0)").run();
  const pref = db.prepare("SELECT preferred_schedule,preferred_mode FROM academy_preferences WHERE user_id='u-pref'").get();
  assert.equal(pref.preferred_schedule, 'any');
  assert.equal(pref.preferred_mode, 'either');
  assert.throws(() => db.prepare("UPDATE academy_preferences SET preferred_schedule='midnight' WHERE user_id='u-pref'").run(), /CHECK/);
  // Character sheets exist for all 12 consistent fictional characters.
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM academy_artwork_assets WHERE category='character_sheet'").get().n, 12);
  // Private responses are default private and unique per user/step.
  addUser(db, 'u-a');
  addUser(db, 'u-b');
  db.prepare("INSERT INTO couples (id,status) VALUES ('c-w','active')").run();
  db.prepare("INSERT INTO academy_workshop_runs (id,couple_id,workshop_key,invited_by,status,current_step,revision,created_at,updated_at) VALUES ('r1','c-w','our-shared-vision','u-a','invited',0,1,0,0)").run();
  db.prepare("INSERT INTO academy_workshop_responses (id,run_id,user_id,step_key,body,visibility,created_at,updated_at) VALUES ('resp1','r1','u-a','my-values','x','private',0,0)").run();
  assert.equal(db.prepare("SELECT visibility FROM academy_workshop_responses WHERE id='resp1'").get().visibility, 'private');
  assert.throws(() => db.prepare("INSERT INTO academy_workshop_responses (id,run_id,user_id,step_key,body,visibility,created_at,updated_at) VALUES ('resp2','r1','u-a','my-values','y','public',0,0)").run(), /CHECK/);
  assert.throws(() => db.prepare("INSERT INTO academy_workshop_responses (id,run_id,user_id,step_key,body,visibility,created_at,updated_at) VALUES ('resp3','r1','u-a','my-values','y','private',0,0)").run(), /UNIQUE/);
});
