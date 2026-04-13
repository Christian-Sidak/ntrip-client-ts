import { describe, it, expect } from "vitest";
import { RtcmDecoder } from "../src/rtcm-decoder";
import { crc24q } from "../src/crc24q";
import type { RtcmFrame } from "../src/types";

function buildFrame(messageType: number, extraPayload: number[] = []): Buffer {
  const payload = Buffer.alloc(2 + extraPayload.length);
  payload[0] = (messageType >> 4) & 0xff;
  payload[1] = (messageType & 0x0f) << 4;
  for (let i = 0; i < extraPayload.length; i++) {
    payload[2 + i] = extraPayload[i];
  }

  const header = Buffer.from([0xd3, (payload.length >> 8) & 0x03, payload.length & 0xff]);
  const frameWithoutCrc = Buffer.concat([header, payload]);
  const crc = crc24q(frameWithoutCrc);
  const crcBuf = Buffer.from([(crc >> 16) & 0xff, (crc >> 8) & 0xff, crc & 0xff]);
  return Buffer.concat([frameWithoutCrc, crcBuf]);
}

describe("RtcmDecoder", () => {
  it("decodes a single frame", async () => {
    const frame = buildFrame(1005, [0x00, 0x10, 0x20, 0x30]);
    const decoder = new RtcmDecoder();
    const frames: RtcmFrame[] = [];

    decoder.on("rtcm", (f: RtcmFrame) => frames.push(f));

    await new Promise<void>((resolve) => {
      decoder.write(frame, () => {
        decoder.end(() => resolve());
      });
    });

    expect(frames).toHaveLength(1);
    expect(frames[0].messageType).toBe(1005);
  });

  it("decodes multiple frames", async () => {
    const frame1 = buildFrame(1005);
    const frame2 = buildFrame(1077, [0x01, 0x02]);
    const combined = Buffer.concat([frame1, frame2]);

    const decoder = new RtcmDecoder();
    const frames: RtcmFrame[] = [];
    decoder.on("rtcm", (f: RtcmFrame) => frames.push(f));

    await new Promise<void>((resolve) => {
      decoder.write(combined, () => decoder.end(() => resolve()));
    });

    expect(frames).toHaveLength(2);
  });

  it("skips garbage before frame", async () => {
    const garbage = Buffer.from([0x01, 0x02, 0x03, 0x04]);
    const frame = buildFrame(1005);
    const combined = Buffer.concat([garbage, frame]);

    const decoder = new RtcmDecoder();
    const frames: RtcmFrame[] = [];
    decoder.on("rtcm", (f: RtcmFrame) => frames.push(f));

    await new Promise<void>((resolve) => {
      decoder.write(combined, () => decoder.end(() => resolve()));
    });

    expect(frames).toHaveLength(1);
  });

  it("handles empty input", async () => {
    const decoder = new RtcmDecoder();
    const frames: RtcmFrame[] = [];
    decoder.on("rtcm", (f: RtcmFrame) => frames.push(f));

    await new Promise<void>((resolve) => {
      decoder.end(() => resolve());
    });

    expect(frames).toHaveLength(0);
  });
});
