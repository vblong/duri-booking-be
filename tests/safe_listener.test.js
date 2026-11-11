import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { EventEmitter } from "node:events";
import { guardListener } from "../helper/safe_listener.js";

const tick = () => new Promise((resolve) => setImmediate(resolve));

describe("guardListener", () => {
  test("passes the data on and ignores the return value", async () => {
    const received = [];
    const errors = [];
    guardListener((data) => { received.push(data); return "ignored"; }, (e) => errors.push(e))({ id: 1 });
    assert.deepEqual(received, [{ id: 1 }]);
    assert.deepEqual(errors, []);
  });

  test("a synchronous throw is reported and does not reach the caller", () => {
    const errors = [];
    const guarded = guardListener(() => { throw new Error("sync boom"); }, (e) => errors.push(e.message));
    assert.doesNotThrow(() => guarded({}));
    assert.deepEqual(errors, ["sync boom"]);
  });

  test("a rejected promise is reported and never becomes an unhandled rejection", async () => {
    const unhandled = [];
    const onUnhandled = (reason) => unhandled.push(reason);
    process.on("unhandledRejection", onUnhandled);
    try {
      const errors = [];
      guardListener(async () => { throw new Error("async boom"); }, (e) => errors.push(e.message))({});
      await tick();
      await tick();
      assert.deepEqual(errors, ["async boom"]);
      assert.deepEqual(unhandled, []);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  test("a promise that resolves reports nothing", async () => {
    const errors = [];
    guardListener(async () => "fine", (e) => errors.push(e))({});
    await tick();
    assert.deepEqual(errors, []);
  });

  test("an error handler that throws is contained too", async () => {
    const guarded = guardListener(async () => { throw new Error("x"); }, () => { throw new Error("handler broke"); });
    assert.doesNotThrow(() => guarded({}));
    await tick();
    assert.doesNotThrow(() => guardListener(() => { throw new Error("y"); }, () => { throw new Error("handler broke"); })({}));
  });

  test("on an emitter: a failing listener does not stop the others or the emitter", async () => {
    const emitter = new EventEmitter();
    const errors = [];
    const ran = [];
    const onError = (e) => errors.push(e.message);
    emitter.on("booking", guardListener(() => { ran.push("a"); throw new Error("a failed"); }, onError));
    emitter.on("booking", guardListener(async () => { ran.push("b"); throw new Error("b failed"); }, onError));
    emitter.on("booking", guardListener(() => { ran.push("c"); }, onError));
    assert.doesNotThrow(() => emitter.emit("booking", {}));
    await tick();
    assert.deepEqual(ran, ["a", "b", "c"]);
    assert.deepEqual(errors.sort(), ["a failed", "b failed"]);
  });
});
