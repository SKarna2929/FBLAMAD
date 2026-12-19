/* Runs PGlite outside Jest's module sandbox (it needs real dynamic import). Talks over IPC. */
const { PGlite } = require('@electric-sql/pglite');

let db = null;
process.on('message', async (msg) => {
  try {
    if (msg.type === 'open') {
      if (db) await db.close();
      db = new PGlite();
      await db.exec(msg.setup);
      process.send({ id: msg.id, ok: true });
    } else if (msg.type === 'query') {
      const sub = msg.uid ? String(msg.uid).replace(/[^0-9a-f-]/gi, '') : '';
      await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${sub}', false);` + (msg.role ? ` set role ${msg.role};` : ''));
      try {
        const res = await db.query(msg.sql, msg.params || []);
        process.send({ id: msg.id, ok: true, rows: res.rows });
      } finally {
        await db.exec('reset role');
      }
    } else if (msg.type === 'close') {
      if (db) await db.close();
      process.send({ id: msg.id, ok: true });
      process.exit(0);
    }
  } catch (e) {
    process.send({ id: msg.id, ok: false, error: String(e && e.message ? e.message : e), code: e && e.code });
  }
});
