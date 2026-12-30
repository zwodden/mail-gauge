import { EventEmitter } from "node:events";
import { lookup } from "node:dns/promises";
import http from "node:http";
import { afterEach, expect, it, vi } from "vitest";
import { checkLiveUrl, fetchPublicPage, isSafePublicUrl } from "../src/live/check.js";
import { isPrivateAddress } from "../src/net/address.js";

vi.mock("node:dns/promises", () => ({ lookup: vi.fn() }));
afterEach(() => { vi.restoreAllMocks(); vi.resetAllMocks(); });

it("blocks special-use and translation space without rejecting adjacent public prefixes", () => {
  for (const ip of ["192.0.2.1", "192.88.99.1", "198.51.100.2", "203.0.113.254", "2001:db8::1", "3fff:fff::1", "2002::1", "64:ff9b::1", "::ffff:127.0.0.1"]) {
    expect(isPrivateAddress(ip)).toBe(true);
  }
  for (const ip of ["198.51.99.1", "203.0.114.1", "192.0.3.1", "2606:4700:4700::1111"]) {
    expect(isPrivateAddress(ip)).toBe(false);
  }
  expect(isSafePublicUrl("http://[64:ff9b::1]/").ok).toBe(false);
});

it("checks every DNS answer and limits the entire lookup", async () => {
  const send = vi.spyOn(http, "request").mockImplementation(() => { throw new Error("No transport expected"); });
  vi.mocked(lookup).mockResolvedValueOnce([{ address: "198.51.99.1", family: 4 }, { address: "::1", family: 6 }]);
  expect((await checkLiveUrl("http://seed.example")).reason).toMatch(/private/);
  vi.mocked(lookup).mockImplementationOnce(() => new Promise(() => {}));
  expect((await checkLiveUrl("http://seed.example", 20)).reason).toMatch(/timed out/);
  expect(send).not.toHaveBeenCalled();
});

it("checks each redirect and settles oversized and prematurely closed bodies", async () => {
  let mode = "redirect";
  vi.mocked(lookup).mockResolvedValue([{ address: "198.51.99.1", family: 4 }]);
  const send = vi.spyOn(http, "request").mockImplementation(((_options: unknown, callback: (res: EventEmitter) => void) => {
    const request = Object.assign(new EventEmitter(), {
      end() {
        const res = Object.assign(new EventEmitter(), {
          statusCode: mode === "redirect" ? 302 : 200,
          headers: { location: "http://localhost/" }, destroy() { res.emit("close"); },
        });
        callback(res);
        if (mode === "large") res.emit("data", Buffer.alloc(64001));
        if (mode === "closed") res.emit("close");
      },
    });
    return request;
  }) as never);
  expect((await checkLiveUrl("http://seed.example")).ok).toBe(false);
  expect(send).toHaveBeenCalledTimes(1);
  mode = "large";
  expect((await fetchPublicPage("http://seed.example")).reason).toMatch(/limit/);
  mode = "closed";
  expect((await fetchPublicPage("http://seed.example")).reason).toMatch(/closed/);
});
