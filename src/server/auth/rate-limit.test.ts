import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { clearFailures, isBlocked, recordFailure } = await import(
  "./rate-limit"
);

describe("login rate limit", () => {
  it("blocks a key after 10 failures and frees it after 15 minutes", () => {
    const keys = ["email:a@example.com"];
    const start = 1_000_000;
    for (let i = 0; i < 9; i++) recordFailure(keys, start);
    expect(isBlocked(keys, start)).toBe(false);
    recordFailure(keys, start);
    expect(isBlocked(keys, start)).toBe(true);
    expect(isBlocked(keys, start + 15 * 60 * 1000)).toBe(false);
  });

  it("frees a key after a successful login", () => {
    const keys = ["ip:192.0.2.1"];
    for (let i = 0; i < 10; i++) recordFailure(keys);
    clearFailures(keys);
    expect(isBlocked(keys)).toBe(false);
  });
});
