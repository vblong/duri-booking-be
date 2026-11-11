import mysql from "mysql2/promise";

/** The lock could not be acquired within the timeout (someone else holds it). */
export class LockTimeoutError extends Error {
  constructor(name) {
    super(`Could not acquire lock ${name}`);
    this.name = "LockTimeoutError";
  }
}

/**
 * Builds `withNamedLock(name, fn, timeoutSeconds?)`: runs `fn` while holding the database
 * lock `name` (GET_LOCK / RELEASE_LOCK, same on MySQL and MariaDB). Only one holder per
 * name exists across all connections and all server processes; the others wait up to
 * `timeoutSeconds` and then get a LockTimeoutError.
 *
 * A lock belongs to one database connection, so the lock is taken on a connection that
 * is used for nothing else. `getPool` must therefore return a pool that is NOT used for
 * the work inside `fn`: waiting callers each park one connection in GET_LOCK, and if
 * they shared the pool with the holder, the holder could not get a connection to finish.
 * A crashed process or a dropped connection frees its lock automatically.
 */
export function createNamedLock(getPool, defaultTimeoutSeconds = 10) {
  return async function withNamedLock(
    name,
    fn,
    timeoutSeconds = defaultTimeoutSeconds,
  ) {
    const connection = await getPool().getConnection();

    let rows;
    try {
      [rows] = await connection.query("SELECT GET_LOCK(?, ?) AS acquired", [
        name,
        timeoutSeconds,
      ]);
    } catch (err) {
      connection.destroy();
      throw err;
    }
    if (Number(rows?.[0]?.acquired) !== 1) {
      connection.release();
      throw new LockTimeoutError(name);
    }

    try {
      return await fn();
    } finally {
      try {
        await connection.query("SELECT RELEASE_LOCK(?)", [name]);
        connection.release();
      } catch {
        // A broken connection drops its locks when the session ends
        connection.destroy();
      }
    }
  };
}

let lockPool;
// Created on first use: separate from the pools used for the actual work (see above)
function getLockPool() {
  lockPool ??= mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 20,
    queueLimit: 0,
    maxIdle: 2,
    idleTimeout: 60_000, // do not keep connections the server may have closed
  });
  return lockPool;
}

export const withNamedLock = createNamedLock(getLockPool);
