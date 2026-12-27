import assert from "node:assert/strict";
import test from "node:test";
import { shareDigitalCard } from "../src/pages/shareDigitalCard.js";

const shareData = { title: "Khen Joshua Verson", url: "https://khenjoshua.dev/connect" };

test("sends the card URL and title to native sharing", async () => {
  let payload;
  const browser = { share: async (data) => { payload = data; } };
  assert.equal(await shareDigitalCard(browser), "shared");
  assert.deepEqual(payload, shareData);
});

test("does not copy after native sharing is cancelled", async () => {
  let copied = false;
  const browser = {
    share: async () => { throw new DOMException("Cancelled", "AbortError"); },
    clipboard: { writeText: async () => { copied = true; } },
  };
  assert.equal(await shareDigitalCard(browser, shareData), "cancelled");
  assert.equal(copied, false);
});

test("copies when native sharing is unavailable or rejected", async () => {
  for (const share of [undefined, async () => { throw new Error("Not allowed"); }]) {
    let copiedUrl;
    const browser = { share, clipboard: { writeText: async (url) => { copiedUrl = url; } } };
    assert.equal(await shareDigitalCard(browser), "copied");
    assert.equal(copiedUrl, shareData.url);
  }
});

test("offers manual copying when clipboard access is unavailable", async () => {
  assert.equal(await shareDigitalCard({}, shareData), "manual");
});
