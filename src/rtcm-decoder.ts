import { Transform, TransformCallback } from "stream";
import { crc24q, verifyCrc24q } from "./crc24q";
import type { RtcmFrame } from "./types";

const PREAMBLE = 0xd3;
const MAX_PAYLOAD = 1023;
const HEADER_SIZE = 3;
const CRC_SIZE = 3;

/**
 * Node.js Transform stream that decodes RTCM 3.x binary frames.
 *
 * Pipe raw NTRIP data through this to get individual RTCM frames.
 * Emits 'rtcm' events for each decoded frame, and also passes
 * frames through as JSON in objectMode.
 */
export class RtcmDecoder extends Transform {
  private buffer = Buffer.alloc(0);

  constructor() {
    super({ readableObjectMode: true, writableObjectMode: false });
  }

  _transform(chunk: Buffer, _encoding: string, callback: TransformCallback): void {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    this.processBuffer();
    callback();
  }

  _flush(callback: TransformCallback): void {
    this.processBuffer();
    callback();
  }

  private processBuffer(): void {
    while (this.buffer.length >= HEADER_SIZE + CRC_SIZE) {
      // Scan for preamble
      const preambleIndex = this.buffer.indexOf(PREAMBLE);
      if (preambleIndex === -1) {
        this.buffer = Buffer.alloc(0);
        return;
      }
      if (preambleIndex > 0) {
        this.buffer = this.buffer.subarray(preambleIndex);
      }

      if (this.buffer.length < HEADER_SIZE) return;

      // Check reserved bits (must be 0)
      const reserved = (this.buffer[1] >> 2) & 0x3f;
      if (reserved !== 0) {
        this.buffer = this.buffer.subarray(1);
        continue;
      }

      // Read 10-bit payload length
      const payloadLength = ((this.buffer[1] & 0x03) << 8) | this.buffer[2];
      if (payloadLength > MAX_PAYLOAD) {
        this.buffer = this.buffer.subarray(1);
        continue;
      }

      const frameSize = HEADER_SIZE + payloadLength + CRC_SIZE;
      if (this.buffer.length < frameSize) return; // need more data

      const frame = this.buffer.subarray(0, frameSize);

      // Validate CRC
      if (!verifyCrc24q(frame)) {
        this.buffer = this.buffer.subarray(1);
        continue;
      }

      // Extract message type (first 12 bits of payload)
      let messageType = 0;
      if (payloadLength >= 2) {
        messageType = (frame[3] << 4) | ((frame[4] & 0xf0) >> 4);
      }

      const payload = Buffer.from(frame.subarray(HEADER_SIZE, HEADER_SIZE + payloadLength));

      const rtcmFrame: RtcmFrame = { messageType, payload, frameSize };
      this.emit("rtcm", rtcmFrame);
      this.push(rtcmFrame);

      this.buffer = this.buffer.subarray(frameSize);
    }
  }
}
