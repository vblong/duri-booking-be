import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createNamedLock, LockTimeoutError } from "../db/named_lock.js";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// A fake database that behaves like GET_LOCK / RELEASE_LOCK: one owner per name,
// waiters queue up and give up after the timeout (in seconds).
function fakeDatabase() {
  const owners = new Map(); // name -> connection
  const waiters = new Map(); // name -> [{ connection, resolve, timer }]
  const stats = { created: 0, released: 0, destroyed: 0, failGetLock: false, failRelease: false };

  const grant = (name, connection) => owners.set(name, connection);
  const next = (name) => {
    const queue = waiters.get(name) ?? [];
    const waiter = queue.shift();
    if (!waiter) return owners.delete(name);
    clearTimeout(waiter.timer);
    grant(name, waiter.connection);
    waiter.resolve([[{ acquired: 1 }]]);
  };

  const pool = {
    async getConnection() {
      stats.created++;
      const connection = {
        async query(sql, [name, timeout]) {
          if (sql.includes("GET_LOCK")) {
            if (stats.failGetLock) throw new Error("connection lost");
            if (!owners.has(name)) {
              grant(name, connection);
              return [[{ acquired: 1 }]];
            }
            return new Promise((resolve) => {
              const waiter = { connection, resolve };
              waiter.timer = setTimeout(() => {
                waiters.set(name, (waiters.get(name) ?? []).filter((w) => w !== waiter));
                resolve([[{ acquired: 0 }]]);
              }, timeout * 1000);
              waiters.set(name, [...(waiters.get(name) ?? []), waiter]);
            });
          }
          if (stats.failRelease) throw new Error("connection lost");
          if (owners.get(name) === connection) next(name);
          return [[{ released: 1 }]];
        },
        release: () => stats.released++,
        destroy: () => stats.destroyed++,
      };
      return connection;
    },
  };
  return { pool, stats };
}

describe("withNamedLock", () => {
  test("only one holder per name at a time, everybody gets its turn in order", async () => {
    const { pool } = fakeDatabase();
    const withLock = createNamedLock(() => pool);
    let running = 0;
    let maxRunning = 0;
    const order = [];
    await Promise.all(
      [1, 2, 3, 4, 5].map((n) =>
        withLock("studio-a", async () => {
          running++;
          maxRunning = Math.max(maxRunning, running);
          await sleep(5);
          order.push(n);
          running--;
        }),
      ),
    );
    assert.equal(maxRunning, 1);
    assert.deepEqual(order, [1, 2, 3, 4, 5]);
  });

  test("different names do not block each other", async () => {
    const { pool } = fakeDatabase();
    const withLock = createNamedLock(() => pool);
    let running = 0;
    let maxRunning = 0;
    await Promise.all(
      ["studio-a", "studio-b", "studio-c"].map((name) =>
        withLock(name, async () => {
          running++;
          maxRunning = Math.max(maxRunning, running);
          await sleep(20);
          running--;
        }),
      ),
    );
    assert.equal(maxRunning, 3);
  });

  test("returns the value of fn", async () => {
    const { pool } = fakeDatabase();
    const withLock = createNamedLock(() => pool);
    assert.equal(await withLock("studio-a", async () => 42), 42);
  });

  test("an error in fn is passed on and the lock is released for the next one", async () => {
    const { pool, stats } = fakeDatabase();
    const withLock = createNamedLock(() => pool);
    const failing = withLock("studio-a", async () => {
      await sleep(5);
      throw new Error("boom");
    });
    const waiting = withLock("studio-a", async () => "second ran");
    await assert.rejects(failing, /boom/);
    assert.equal(await waiting, "second ran");
    assert.equal(stats.released, 2);
    assert.equal(stats.destroyed, 0);
  });

  test("times out with LockTimeoutError, never runs fn and gives the connection back", async () => {
    const { pool, stats } = fakeDatabase();
    const withLock = createNamedLock(() => pool);
    const holder = withLock("studio-a", () => sleep(100));
    await sleep(5);
    let ran = false;
    await assert.rejects(
      withLock("studio-a", async () => { ran = true; }, 0.02),
      (err) => err instanceof LockTimeoutError && /studio-a/.test(err.message),
    );
    assert.equal(ran, false);
    await holder;
    assert.equal(stats.destroyed, 0);
    assert.equal(stats.released, stats.created);
  });

  test("a failing GET_LOCK destroys the connection and reports the error", async () => {
    const { pool, stats } = fakeDatabase();
    const withLock = createNamedLock(() => pool);
    stats.failGetLock = true;
    await assert.rejects(withLock("studio-a", async () => "never"), /connection lost/);
    assert.equal(stats.destroyed, 1);
    assert.equal(stats.released, 0);
  });

  test("a failing RELEASE_LOCK destroys the connection but still returns the result", async () => {
    const { pool, stats } = fakeDatabase();
    const withLock = createNamedLock(() => pool);
    const result = await withLock("studio-a", async () => {
      stats.failRelease = true;
      return "done";
    });
    assert.equal(result, "done");
    assert.equal(stats.destroyed, 1);
  });
});
