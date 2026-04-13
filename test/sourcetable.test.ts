import { describe, it, expect } from "vitest";
import { parseSourcetable } from "../src/sourcetable";

const SAMPLE = [
  "CAS;rtk2go.com;2101;NtripInfoCaster;BKG;0;USA;37.0;-122.0;0;0;misc",
  "NET;RTCM-Ntrip;BKG;B;N;http://example.com;;;",
  "STR;CMR_NEAR;CMR_NEAR;RTCM 3.2;1004(1),1005(10);2;GPS+GLO;SNIP;USA;37.7749;-122.4194;1;0;sNTRIP;none;N;N;5200;misc",
  "STR;VRS_GPS;My VRS;RTCM 3.3;1074(1);2;GPS+GLO+GAL;MyNet;DEU;50.1109;8.6821;1;1;Trimble;none;B;N;8000;",
  "ENDSOURCETABLE",
].join("\r\n");

describe("parseSourcetable", () => {
  it("parses all entry types", () => {
    const table = parseSourcetable(SAMPLE);
    expect(table.casters).toHaveLength(1);
    expect(table.networks).toHaveLength(1);
    expect(table.streams).toHaveLength(2);
    expect(table.entries).toHaveLength(4);
  });

  it("parses caster entry", () => {
    const table = parseSourcetable(SAMPLE);
    const cas = table.casters[0];
    expect(cas.host).toBe("rtk2go.com");
    expect(cas.port).toBe(2101);
    expect(cas.identifier).toBe("NtripInfoCaster");
    expect(cas.country).toBe("USA");
  });

  it("parses stream entry", () => {
    const table = parseSourcetable(SAMPLE);
    const str = table.streams[0];
    expect(str.mountpoint).toBe("CMR_NEAR");
    expect(str.format).toBe("RTCM 3.2");
    expect(str.navSystem).toBe("GPS+GLO");
    expect(str.latitude).toBeCloseTo(37.7749, 3);
    expect(str.longitude).toBeCloseTo(-122.4194, 3);
    expect(str.nmea).toBe(true);
    expect(str.fee).toBe(false);
  });

  it("parses network entry", () => {
    const table = parseSourcetable(SAMPLE);
    const net = table.networks[0];
    expect(net.identifier).toBe("RTCM-Ntrip");
    expect(net.operator).toBe("BKG");
    expect(net.authentication).toBe("B");
  });

  it("handles empty sourcetable", () => {
    const table = parseSourcetable("ENDSOURCETABLE\r\n");
    expect(table.entries).toHaveLength(0);
  });
});
