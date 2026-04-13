import * as net from "net";
import { EventEmitter } from "events";
import type { NtripClientOptions, NtripVersion, RtcmFrame } from "./types";
import { parseSourcetable, Sourcetable } from "./sourcetable";
import { RtcmDecoder } from "./rtcm-decoder";

function buildRequest(
  path: string,
  host: string,
  port: number,
  version: NtripVersion,
  username?: string,
  password?: string,
  nmeaGga?: string
): string {
  const lines: string[] = [];

  if (version === "1") {
    lines.push(`GET ${path} HTTP/1.0`);
    lines.push("User-Agent: NTRIP ntrip-client/0.1.0");
    lines.push("Accept: */*");
  } else {
    lines.push(`GET ${path} HTTP/1.1`);
    lines.push(`Host: ${host}${port !== 2101 ? ":" + port : ""}`);
    lines.push("Ntrip-Version: Ntrip/2.0");
    lines.push("User-Agent: NTRIP ntrip-client/0.1.0");
    lines.push("Accept: */*");
    lines.push("Connection: close");
  }

  if (username) {
    const encoded = Buffer.from(`${username}:${password ?? ""}`).toString("base64");
    lines.push(`Authorization: Basic ${encoded}`);
  }

  if (nmeaGga) {
    lines.push(`Ntrip-GGA: ${nmeaGga}`);
  }

  return lines.join("\r\n") + "\r\n\r\n";
}

function parseResponseHead(data: string): {
  statusCode: number;
  statusLine: string;
  headers: Record<string, string>;
  bodyStart: number;
} {
  const headEnd = data.indexOf("\r\n\r\n");
  if (headEnd === -1) throw new Error("Incomplete response headers");

  const headStr = data.substring(0, headEnd);
  const lines = headStr.split("\r\n");
  const statusLine = lines[0];

  const parts = statusLine.split(/\s+/, 3);
  if (parts.length < 2) throw new Error("Malformed response: " + statusLine);
  const statusCode = parseInt(parts[1], 10);
  if (isNaN(statusCode)) throw new Error("Invalid status code: " + statusLine);

  const headers: Record<string, string> = {};
  for (let i = 1; i < lines.length; i++) {
    const colon = lines[i].indexOf(":");
    if (colon > 0) {
      headers[lines[i].substring(0, colon).trim().toLowerCase()] =
        lines[i].substring(colon + 1).trim();
    }
  }

  return { statusCode, statusLine, headers, bodyStart: headEnd + 4 };
}

export interface NtripClientEvents {
  data: (chunk: Buffer) => void;
  rtcm: (frame: RtcmFrame) => void;
  error: (err: Error) => void;
  close: () => void;
  sourcetable: (table: Sourcetable) => void;
}

/**
 * NTRIP client for connecting to NTRIP casters and receiving GNSS correction data.
 *
 * Supports NTRIP v1 (ICY) and v2 (HTTP/1.1) protocols.
 *
 * @example
 * ```ts
 * import { NtripClient } from "ntrip-client";
 *
 * // Fetch sourcetable
 * const table = await NtripClient.getSourcetable({ host: "rtk2go.com", port: 2101 });
 * console.log(table.streams);
 *
 * // Stream RTCM corrections
 * const client = new NtripClient({
 *   host: "rtk2go.com",
 *   port: 2101,
 *   mountpoint: "MY_MOUNT",
 *   username: "user",
 *   password: "pass",
 * });
 *
 * client.on("rtcm", (frame) => {
 *   console.log(`RTCM type ${frame.messageType}, ${frame.payload.length} bytes`);
 * });
 *
 * client.connect();
 * ```
 */
export class NtripClient extends EventEmitter {
  private options: Required<
    Pick<NtripClientOptions, "host" | "port" | "version" | "connectTimeoutMs" | "readTimeoutMs">
  > &
    NtripClientOptions;
  private socket: net.Socket | null = null;
  private decoder: RtcmDecoder | null = null;
  private closed = false;

  constructor(options: NtripClientOptions) {
    super();
    this.options = {
      version: "1",
      connectTimeoutMs: 10_000,
      readTimeoutMs: 30_000,
      ...options,
    };
  }

  /**
   * Fetch and parse the sourcetable from the caster (one-shot).
   */
  static getSourcetable(
    options: Pick<NtripClientOptions, "host" | "port" | "username" | "password" | "version">
  ): Promise<Sourcetable> {
    const version = options.version ?? "1";
    return new Promise((resolve, reject) => {
      const socket = net.createConnection({ host: options.host, port: options.port }, () => {
        const request = buildRequest(
          "/",
          options.host,
          options.port,
          version,
          options.username,
          options.password
        );
        socket.write(request);
      });

      socket.setTimeout(10_000);
      let responseData = "";

      socket.on("data", (chunk) => {
        responseData += chunk.toString("ascii");
      });

      socket.on("end", () => {
        try {
          const { statusCode, statusLine, bodyStart } = parseResponseHead(responseData);
          if (statusCode !== 200) {
            reject(new Error("Sourcetable request failed: " + statusLine));
            return;
          }
          const body = responseData.substring(bodyStart);
          resolve(parseSourcetable(body));
        } catch (e) {
          reject(e);
        }
      });

      socket.on("error", reject);
      socket.on("timeout", () => {
        socket.destroy();
        reject(new Error("Connection timed out"));
      });
    });
  }

  /**
   * Connect to the mountpoint and start streaming data.
   * Emits 'data' for raw chunks and 'rtcm' for decoded RTCM frames.
   */
  connect(): void {
    if (!this.options.mountpoint) {
      throw new Error("mountpoint is required for streaming. Use getSourcetable() to list them.");
    }

    this.closed = false;
    const { host, port, mountpoint, version, username, password, nmeaGga, connectTimeoutMs } =
      this.options;

    this.decoder = new RtcmDecoder();
    this.decoder.on("rtcm", (frame: RtcmFrame) => this.emit("rtcm", frame));

    this.socket = net.createConnection({ host, port }, () => {
      const path = mountpoint.startsWith("/") ? mountpoint : "/" + mountpoint;
      const request = buildRequest(path, host, port, version, username, password, nmeaGga);
      this.socket!.write(request);
    });

    this.socket.setTimeout(connectTimeoutMs);

    let headParsed = false;
    let headBuffer = "";

    this.socket.on("data", (chunk: Buffer) => {
      if (this.closed) return;

      if (!headParsed) {
        headBuffer += chunk.toString("ascii");
        const headEnd = headBuffer.indexOf("\r\n\r\n");
        if (headEnd === -1) return;

        try {
          const { statusCode, statusLine, headers } = parseResponseHead(headBuffer);

          if (statusCode === 401) {
            this.destroy(new Error("Authentication failed (401). Check credentials."));
            return;
          }
          if (headers["content-type"]?.includes("gnss/sourcetable")) {
            this.destroy(
              new Error(`Mountpoint '${mountpoint}' not found. Server returned sourcetable.`)
            );
            return;
          }
          if (statusCode !== 200) {
            this.destroy(new Error("Stream request failed: " + statusLine));
            return;
          }

          headParsed = true;
          this.socket!.setTimeout(0); // disable timeout for streaming

          // Process leftover body data
          const bodyStart = headEnd + 4;
          if (bodyStart < headBuffer.length) {
            const remaining = Buffer.from(headBuffer.substring(bodyStart), "ascii");
            this.emit("data", remaining);
            this.decoder!.write(remaining);
          }
        } catch (e) {
          this.destroy(e as Error);
        }
        return;
      }

      this.emit("data", chunk);
      this.decoder!.write(chunk);
    });

    this.socket.on("error", (err) => this.emit("error", err));
    this.socket.on("close", () => {
      this.emit("close");
      this.decoder?.end();
    });
    this.socket.on("timeout", () => {
      this.destroy(new Error("Connection timed out"));
    });
  }

  /**
   * Send an updated GGA sentence on the active connection (for VRS).
   */
  sendGga(nmeaGga: string): void {
    if (!this.socket || this.socket.destroyed) {
      throw new Error("Not connected");
    }
    this.socket.write(nmeaGga + "\r\n");
  }

  /**
   * Close the connection.
   */
  close(): void {
    this.closed = true;
    this.socket?.destroy();
    this.decoder?.end();
  }

  private destroy(err: Error): void {
    this.emit("error", err);
    this.close();
  }
}
