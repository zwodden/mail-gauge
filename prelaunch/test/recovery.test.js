import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync, backup } from 'node:sqlite';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Deliberately local and synthetic: no Cloudflare credentials, network, or real
// subscriber rows. Demonstrates recovery requirements, not a D1 restore tool.
test('isolated backup recovery keeps post-snapshot opt-outs suppressed', async () => {
  const root = mkdtempSync(join(tmpdir(), 'premailcheck-recovery-'));
  const live = new DatabaseSync(':memory:');
  let restored;
  try {
    live.exec(readFileSync(new URL('../migrations/0001_waitlist.sql', import.meta.url), 'utf8'));
    const add = live.prepare('INSERT INTO subscribers (id,email,state,consent_version,requested_at,confirmed_at,next_request_at) VALUES (?,?,?,?,?,?,?)');
    add.run('a','a@example.test','confirmed','launch-only-v1',100,100,100);
    add.run('b','b@example.test','confirmed','launch-only-v1',100,100,100);
    add.run('c','c@example.test','pending','launch-only-v1',100,null,100);
    await backup(live, join(root,'snapshot.sqlite'));
    // A user opts out after the recovery point. Preserve the suppression record.
    live.prepare("UPDATE subscribers SET state='unsubscribed', unsubscribed_at=?,verify_hash=NULL,verify_expires_at=NULL WHERE id=?").run(200,'b');
    add.run('d','d@example.test','confirmed','launch-only-v1',210,210,210);
    live.prepare("UPDATE subscribers SET state='unsubscribed',unsubscribed_at=? WHERE id=?").run(220,'d');
    const suppressions = live.prepare("SELECT * FROM subscribers WHERE state='unsubscribed'").all();
    // Simulated data loss in a disposable memory database only.
    live.exec('DELETE FROM subscribers');
    restored = new DatabaseSync(join(root,'snapshot.sqlite'));
    assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
    assert.equal(restored.prepare('SELECT count(*) AS n FROM subscribers').get().n,3);
    const suppress = restored.prepare(`INSERT INTO subscribers
      (id,email,state,consent_version,requested_at,confirmed_at,unsubscribed_at,next_request_at)
      VALUES (?,?, 'unsubscribed',?,?,?,?,?)
      ON CONFLICT(email) DO UPDATE SET state='unsubscribed',unsubscribed_at=MAX(COALESCE(subscribers.unsubscribed_at,0),excluded.unsubscribed_at),
        verify_hash=NULL,verify_expires_at=NULL`);
    restored.exec('BEGIN');
    for (const row of suppressions) suppress.run(row.id,row.email,row.consent_version,row.requested_at,row.confirmed_at,row.unsubscribed_at,row.next_request_at);
    restored.exec('COMMIT');
    const eligible = restored.prepare("SELECT email FROM subscribers WHERE state='confirmed' AND consent_version='launch-only-v1' ORDER BY email").all().map(r=>r.email);
    assert.deepEqual(eligible,['a@example.test']);
    assert.deepEqual(restored.prepare("SELECT email FROM subscribers WHERE state='unsubscribed' ORDER BY email").all().map(r=>r.email),['b@example.test','d@example.test']);
    assert.equal(restored.prepare("SELECT state FROM subscribers WHERE id='c'").get().state,'pending');
    assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  } finally {
    restored?.close();
    live.close();
    rmSync(root,{recursive:true,force:true});
  }
});
