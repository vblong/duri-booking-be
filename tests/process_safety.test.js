import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { spawnSync } from "node:child_process";
import { describe, test } from "node:test";
import { installUnhandledRejectionHandler } from "../helper/process_safety.js";

const moduleUrl = new URL("../helper/process_safety.js", import.meta.url).href;
const run = (code) =>
  spawnSync(process.execPath, ["--input-type=module", "-e", code], { encoding: "utf8", timeout: 20000 });

describe("installUnhandledRejectionHandler (fake process)", () => {
  test("logs an Error with its stack and keeps nothing else", () => {
    const proc = new EventEmitter();
    const logged = [];
    installUnhandledRejectionHandler(proc, (...args) => logged.push(args));
    const err = new Error("boom");
    proc.emit("unhandledRejection", err);
    assert.equal(logged.length, 1);
    assert.match(logged[0][0], /keeps running/);
    assert.equal(logged[0][1], err);
  });

  test("a rejection with a non Error value is logged readably", () => {
    const proc = new EventEmitter();
    const logged = [];
    installUnhandledRejectionHandler(proc, (...args) => logged.push(args));
    proc.emit("unhandledRejection", { code: 42 });
    proc.emit("unhandledRejection", "just a string");
    assert.match(logged[0][1], /code: 42/);
    assert.match(logged[1][1], /just a string/);
  });

  test("installing twice does not log everything twice", () => {
    const proc = new EventEmitter();
    const logged = [];
    installUnhandledRejectionHandler(proc, (...args) => logged.push(args));
    installUnhandledRejectionHandler(proc, (...args) => logged.push(args));
    assert.equal(proc.listenerCount("unhandledRejection"), 1);
    proc.emit("unhandledRejection", new Error("x"));
    assert.equal(logged.length, 1);
  });

  test("uninstall removes the handler and allows installing again", () => {
    const proc = new EventEmitter();
    const uninstall = installUnhandledRejectionHandler(proc, () => {});
    uninstall();
    assert.equal(proc.listenerCount("unhandledRejection"), 0);
    installUnhandledRejectionHandler(proc, () => {});
    assert.equal(proc.listenerCount("unhandledRejection"), 1);
  });
});

describe("installUnhandledRejectionHandler (real process)", () => {
  test("control: without the handler a floating rejected promise ends the process", () => {
    const result = run(`
      Promise.reject(new Error("floating promise"));
      setTimeout(() => console.log("STILL ALIVE"), 100);
    `);
    assert.notEqual(result.status, 0);
    assert.doesNotMatch(result.stdout, /STILL ALIVE/);
  });

  test("with the handler the process keeps running and the error is logged", () => {
    const result = run(`
      import { installUnhandledRejectionHandler } from ${JSON.stringify(moduleUrl)};
      installUnhandledRejectionHandler();
      Promise.reject(new Error("floating promise"));
      (async () => { throw new Error("floating async function"); })();
      setTimeout(() => console.log("STILL ALIVE"), 100);
    `);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /STILL ALIVE/);
    assert.match(result.stderr, /keeps running/);
    assert.match(result.stderr, /floating promise/);
    assert.match(result.stderr, /floating async function/);
  });

  test("an uncaught synchronous exception still stops the process", () => {
    const result = run(`
      import { installUnhandledRejectionHandler } from ${JSON.stringify(moduleUrl)};
      installUnhandledRejectionHandler();
      setTimeout(() => { throw new Error("uncaught sync error"); }, 10);
      setTimeout(() => console.log("STILL ALIVE"), 200);
    `);
    assert.notEqual(result.status, 0);
    assert.doesNotMatch(result.stdout, /STILL ALIVE/);
    assert.match(result.stderr, /uncaught sync error/);
  });
});
