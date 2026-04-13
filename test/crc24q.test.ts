import { describe, it, expect } from "vitest";
import { crc24q, verifyCrc24q } from "../src/crc24q";

describe("crc24q", () => {
  it("computes known test vector", () => {
    const data = Buffer.from("123456789");
    expect(crc24q(data)).toBe(0xcde703);
  });

  it("returns 0 for empty input", () => {
    expect(crc24q(Buffer.alloc(0))).toBe(0);
  });

  it("verifies valid frame", () => {
    const header = Buffer.from([0xd3, 0x00, 0x02]);
    const payload = Buffer.from([0x00, 0x10]);
    const frameWithoutCrc = Buffer.concat([header, payload]);

    const crc = crc24q(frameWithoutCrc);
    const crcBytes = Buffer.from([
      (crc >> 16) & 0xff,
      (crc >> 8) & 0xff,
      crc & 0xff,
    ]);
    const frame = Buffer.concat([frameWithoutCrc, crcBytes]);

    expect(verifyCrc24q(frame)).toBe(true);
  });

  it("rejects corrupted frame", () => {
    const frame = Buffer.from([0xd3, 0x00, 0x02, 0x00, 0x10, 0x00, 0x00, 0x00]);
    expect(verifyCrc24q(frame)).toBe(false);
  });
});
