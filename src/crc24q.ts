const POLYNOMIAL = 0x1864cfb;
const TABLE = new Int32Array(256);

for (let i = 0; i < 256; i++) {
  let crc = i << 16;
  for (let j = 0; j < 8; j++) {
    crc <<= 1;
    if (crc & 0x1000000) {
      crc ^= POLYNOMIAL;
    }
  }
  TABLE[i] = crc & 0xffffff;
}

export function crc24q(data: Buffer, offset = 0, length = data.length - offset): number {
  let crc = 0;
  for (let i = offset; i < offset + length; i++) {
    crc = ((crc << 8) & 0xffffff) ^ TABLE[((crc >> 16) ^ data[i]) & 0xff];
  }
  return crc;
}

export function verifyCrc24q(frame: Buffer, offset = 0, length = frame.length - offset): boolean {
  return crc24q(frame, offset, length) === 0;
}
