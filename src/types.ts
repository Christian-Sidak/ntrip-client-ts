export interface NtripClientOptions {
  host: string;
  port: number;
  mountpoint?: string;
  username?: string;
  password?: string;
  version?: NtripVersion;
  /** NMEA GGA sentence for VRS mountpoints */
  nmeaGga?: string;
  connectTimeoutMs?: number;
  readTimeoutMs?: number;
}

export type NtripVersion = "1" | "2";

export interface SourcetableEntry {
  type: "STR" | "CAS" | "NET";
  raw: string[];
}

export interface StreamEntry extends SourcetableEntry {
  type: "STR";
  mountpoint: string;
  identifier: string;
  format: string;
  formatDetails: string;
  carrier: number;
  navSystem: string;
  network: string;
  country: string;
  latitude: number;
  longitude: number;
  nmea: boolean;
  solution: boolean;
  generator: string;
  compression: string;
  authentication: string;
  fee: boolean;
  bitrate: number;
}

export interface CasterEntry extends SourcetableEntry {
  type: "CAS";
  host: string;
  port: number;
  identifier: string;
  operator: string;
  nmea: boolean;
  country: string;
  latitude: number;
  longitude: number;
}

export interface NetworkEntry extends SourcetableEntry {
  type: "NET";
  identifier: string;
  operator: string;
  authentication: string;
  fee: boolean;
}

export interface RtcmFrame {
  messageType: number;
  payload: Buffer;
  frameSize: number;
}
