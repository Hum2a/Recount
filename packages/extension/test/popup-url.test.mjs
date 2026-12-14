import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  domainFromUrlPopup,
  isBlockedPopup,
  shouldSkipUrlPopup,
  tabUrlForPopup,
} from "../src/utils/popup-url.js";
import { normalizeAllowedBaseUrl } from "../src/utils/safe-url.js";

describe("popup URL helpers", () => {
  it("prefers pendingUrl and handles a missing tab", () => {
    assert.equal(tabUrlForPopup({ url: "https://a.example/", pendingUrl: "https://b.example/" }), "https://b.example/");
    assert.equal(tabUrlForPopup({ url: "https://a.example/" }), "https://a.example/");
    assert.equal(tabUrlForPopup(null), null);
    assert.equal(tabUrlForPopup({}), null);
  });

  it("skips browser-internal and non-http(s) pages", () => {
    for (const url of [null, "", "chrome://extensions", "chrome-extension://abc/popup.html", "about:blank", "file:///tmp/x", "not a url"]) {
      assert.equal(shouldSkipUrlPopup(url), true, String(url));
    }
    assert.equal(shouldSkipUrlPopup("https://example.com/page"), false);
    assert.equal(shouldSkipUrlPopup("http://localhost:3000/"), false);
  });

  it("extracts the domain without www", () => {
    assert.equal(domainFromUrlPopup("https://www.Example.com/path?q=1"), "example.com");
    assert.equal(domainFromUrlPopup("https://sub.example.co.uk/"), "sub.example.co.uk");
    assert.equal(domainFromUrlPopup("not a url"), null);
  });

  it("matches blocked hosts and their subdomains only", () => {
    const blocked = ["example.com"];
    assert.equal(isBlockedPopup("example.com", blocked), true);
    assert.equal(isBlockedPopup("www.example.com", blocked), true);
    assert.equal(isBlockedPopup("EXAMPLE.com", blocked), true);
    assert.equal(isBlockedPopup("notexample.com", blocked), false);
    assert.equal(isBlockedPopup("example.com.evil.test", blocked), false);
    assert.equal(isBlockedPopup(null, blocked), false);
  });
});

describe("normalizeAllowedBaseUrl", () => {
  it("accepts https origins and localhost http", () => {
    assert.equal(normalizeAllowedBaseUrl("https://api.example.com"), "https://api.example.com");
    assert.equal(normalizeAllowedBaseUrl("http://localhost:3001"), "http://localhost:3001");
  });

  it("rejects paths, queries and plain-http remote hosts", () => {
    assert.equal(normalizeAllowedBaseUrl("https://api.example.com/path"), null);
    assert.equal(normalizeAllowedBaseUrl("https://api.example.com/?x=1"), null);
    assert.equal(normalizeAllowedBaseUrl("http://api.example.com"), null);
    assert.equal(normalizeAllowedBaseUrl(""), null);
    assert.equal(normalizeAllowedBaseUrl(42), null);
  });
});
