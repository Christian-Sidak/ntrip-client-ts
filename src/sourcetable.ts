import type { SourcetableEntry, StreamEntry, CasterEntry, NetworkEntry } from "./types";

function field(fields: string[], index: number): string {
  return index < fields.length ? fields[index].trim() : "";
}

function intField(fields: string[], index: number): number {
  const v = field(fields, index);
  const n = parseInt(v, 10);
  return isNaN(n) ? 0 : n;
}

function floatField(fields: string[], index: number): number {
  const v = field(fields, index);
  const n = parseFloat(v);
  return isNaN(n) ? 0 : n;
}

export function parseStreamEntry(fields: string[]): StreamEntry {
  return {
    type: "STR",
    raw: fields,
    mountpoint: field(fields, 1),
    identifier: field(fields, 2),
    format: field(fields, 3),
    formatDetails: field(fields, 4),
    carrier: intField(fields, 5),
    navSystem: field(fields, 6),
    network: field(fields, 7),
    country: field(fields, 8),
    latitude: floatField(fields, 9),
    longitude: floatField(fields, 10),
    nmea: field(fields, 11) === "1",
    solution: field(fields, 12) === "1",
    generator: field(fields, 13),
    compression: field(fields, 14),
    authentication: field(fields, 15),
    fee: field(fields, 16).toUpperCase() === "Y",
    bitrate: intField(fields, 17),
  };
}

export function parseCasterEntry(fields: string[]): CasterEntry {
  return {
    type: "CAS",
    raw: fields,
    host: field(fields, 1),
    port: intField(fields, 2),
    identifier: field(fields, 3),
    operator: field(fields, 4),
    nmea: field(fields, 5) === "1",
    country: field(fields, 6),
    latitude: floatField(fields, 7),
    longitude: floatField(fields, 8),
  };
}

export function parseNetworkEntry(fields: string[]): NetworkEntry {
  return {
    type: "NET",
    raw: fields,
    identifier: field(fields, 1),
    operator: field(fields, 2),
    authentication: field(fields, 3),
    fee: field(fields, 4).toUpperCase() === "Y",
  };
}

export interface Sourcetable {
  entries: SourcetableEntry[];
  streams: StreamEntry[];
  casters: CasterEntry[];
  networks: NetworkEntry[];
}

export function parseSourcetable(text: string): Sourcetable {
  const entries: SourcetableEntry[] = [];
  const streams: StreamEntry[] = [];
  const casters: CasterEntry[] = [];
  const networks: NetworkEntry[] = [];

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed === "ENDSOURCETABLE") continue;

    const fields = trimmed.split(";");
    if (fields.length < 2) continue;

    const type = fields[0].trim().toUpperCase();
    switch (type) {
      case "STR": {
        const entry = parseStreamEntry(fields);
        entries.push(entry);
        streams.push(entry);
        break;
      }
      case "CAS": {
        const entry = parseCasterEntry(fields);
        entries.push(entry);
        casters.push(entry);
        break;
      }
      case "NET": {
        const entry = parseNetworkEntry(fields);
        entries.push(entry);
        networks.push(entry);
        break;
      }
    }
  }

  return { entries, streams, casters, networks };
}
