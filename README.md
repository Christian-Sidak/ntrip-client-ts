# @christian-sidak/ntrip-client

[![npm version](https://img.shields.io/npm/v/@christian-sidak/ntrip-client)](https://www.npmjs.com/package/@christian-sidak/ntrip-client)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)

Lightweight TypeScript NTRIP client for receiving GNSS RTK correction data. Zero runtime dependencies.

## Install

```bash
npm install @christian-sidak/ntrip-client
```

## Usage

### List available mountpoints

```ts
import { NtripClient } from "@christian-sidak/ntrip-client";

const table = await NtripClient.getSourcetable({
  host: "rtk2go.com",
  port: 2101,
});

for (const stream of table.streams) {
  console.log(`${stream.mountpoint} - ${stream.format} (${stream.country})`);
}
```

### Stream RTCM corrections

```ts
import { NtripClient } from "@christian-sidak/ntrip-client";

const client = new NtripClient({
  host: "rtk2go.com",
  port: 2101,
  mountpoint: "MY_MOUNT",
  username: "user@example.com",
  password: "none",
});

client.on("rtcm", (frame) => {
  console.log(`RTCM type ${frame.messageType}, ${frame.payload.length} bytes`);
});

client.on("error", (err) => console.error(err));

client.connect();
```

### Stream raw bytes

```ts
client.on("data", (chunk: Buffer) => {
  // Forward raw correction data to a GNSS receiver
  serialPort.write(chunk);
});

client.connect();
```

### VRS (Virtual Reference Station)

For network RTK mountpoints that require your position:

```ts
const client = new NtripClient({
  host: "caster.example.com",
  port: 2101,
  mountpoint: "VRS_MOUNT",
  username: "user",
  password: "pass",
  nmeaGga: "$GPGGA,115739.00,4158.8441,N,09147.4417,W,1,08,0.9,255.7,M,-32.0,M,,*6E",
});

client.connect();

// Update position periodically
setInterval(() => {
  client.sendGga("$GPGGA,115740.00,4158.8442,N,09147.4418,W,1,08,0.9,255.7,M,-32.0,M,,*6F");
}, 10000);
```

### Use the RTCM decoder standalone

```ts
import { RtcmDecoder } from "@christian-sidak/ntrip-client";

const decoder = new RtcmDecoder();

decoder.on("rtcm", (frame) => {
  console.log(`Message type: ${frame.messageType}`);
});

// Pipe any binary RTCM stream through it
someReadableStream.pipe(decoder);
```

## API

### `NtripClient`

- `new NtripClient(options)` - Create a client
- `NtripClient.getSourcetable(options)` - Fetch the caster's sourcetable (static, one-shot)
- `client.connect()` - Connect and start streaming
- `client.sendGga(sentence)` - Send updated GGA position on active connection
- `client.close()` - Disconnect

**Events:** `rtcm`, `data`, `error`, `close`

**Options:**

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `host` | `string` | required | Caster hostname |
| `port` | `number` | required | Caster port (typically 2101) |
| `mountpoint` | `string` | - | Mountpoint name (required for streaming) |
| `username` | `string` | - | Basic auth username |
| `password` | `string` | - | Basic auth password |
| `version` | `"1" \| "2"` | `"1"` | NTRIP protocol version |
| `nmeaGga` | `string` | - | Initial GGA sentence for VRS |
| `connectTimeoutMs` | `number` | `10000` | Connection timeout |
| `readTimeoutMs` | `number` | `30000` | Read timeout |

### `RtcmDecoder`

Node.js Transform stream. Pipe raw NTRIP data through it to decode RTCM 3.x frames. Emits `rtcm` events with `{ messageType, payload, frameSize }`.

### `parseSourcetable(text)`

Parse a raw sourcetable string into structured `StreamEntry`, `CasterEntry`, and `NetworkEntry` objects.

## License

MIT
