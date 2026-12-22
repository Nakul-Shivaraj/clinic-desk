import { describe, expect, it } from "vitest";
import { parseHoursText } from "@/lib/hours-text";
import { buildSlots, effectiveWindows } from "@/lib/slots";
import { addDays, localToUtc } from "@/lib/time";

const h = (hh: number, mm = 0) => hh * 60 + mm;
const MON = "2030-01-07";
const NOW = localToUtc(MON, h(8));

describe("effectiveWindows", () => {
  const base = {
    clinicHours: [{ start: h(9), end: h(20) }],
    doctorHours: [{ start: h(9), end: h(13) }, { start: h(17), end: h(20) }],
  };

  it("keeps doctor hours that are inside clinic hours", () => {
    expect(effectiveWindows(base)).toEqual(base.doctorHours);
  });
  it("cuts doctor hours to clinic hours", () => {
    expect(effectiveWindows({ ...base, clinicHours: [{ start: h(10), end: h(18) }] })).toEqual([
      { start: h(10), end: h(13) },
      { start: h(17), end: h(18) },
    ]);
  });
  it("whole-clinic closure wins", () => {
    expect(effectiveWindows({ ...base, clinicException: { kind: "closed" } })).toEqual([]);
  });
  it("doctor leave wins", () => {
    expect(effectiveWindows({ ...base, doctorException: { kind: "closed" } })).toEqual([]);
  });
  it("changed clinic hours narrow the day", () => {
    const r = effectiveWindows({
      ...base,
      clinicException: { kind: "changed_hours", window: { start: h(9), end: h(11) } },
    });
    expect(r).toEqual([{ start: h(9), end: h(11) }]);
  });
});

describe("buildSlots", () => {
  const windows = [{ start: h(9), end: h(10) }];

  it("makes back-to-back slots", () => {
    const s = buildSlots({ date: MON, slotMinutes: 15, windows, booked: [], now: NOW });
    expect(s).toHaveLength(4);
    expect(s[0].startsAt).toEqual(localToUtc(MON, h(9)));
    expect(s[3].endsAt).toEqual(localToUtc(MON, h(10)));
  });
  it("drops a last slot that doesn't fit", () => {
    expect(buildSlots({ date: MON, slotMinutes: 20, windows: [{ start: h(9), end: h(10, 10) }], booked: [], now: NOW })).toHaveLength(3);
  });
  it("hides slots earlier today", () => {
    const s = buildSlots({ date: MON, slotMinutes: 15, windows, booked: [], now: localToUtc(MON, h(9, 20)) });
    expect(s.map((x) => x.startsAt)).toEqual([localToUtc(MON, h(9, 30)), localToUtc(MON, h(9, 45))]);
  });
  it("hides booked and partly-overlapping slots", () => {
    const booked = [{ startsAt: localToUtc(MON, h(9, 10)), endsAt: localToUtc(MON, h(9, 30)) }];
    const s = buildSlots({ date: MON, slotMinutes: 15, windows, booked, now: NOW });
    expect(s.map((x) => x.startsAt)).toEqual([localToUtc(MON, h(9, 30)), localToUtc(MON, h(9, 45))]);
  });
  it("nothing in the past or more than 30 days ahead", () => {
    expect(buildSlots({ date: addDays(MON, -1), slotMinutes: 15, windows, booked: [], now: NOW })).toEqual([]);
    expect(buildSlots({ date: addDays(MON, 30), slotMinutes: 15, windows, booked: [], now: NOW })).toHaveLength(0);
    expect(buildSlots({ date: addDays(MON, 29), slotMinutes: 15, windows, booked: [], now: NOW })).toHaveLength(4);
  });
  it("uses Asia/Kolkata: 09:00 local is 03:30 UTC", () => {
    expect(localToUtc(MON, h(9)).toISOString()).toBe("2030-01-07T03:30:00.000Z");
  });
});

describe("parseHoursText", () => {
  it("reads several windows per day", () => {
    expect(parseHoursText("Mon 09:00-13:00, 17:00-20:00\nsat 09:00-13:00")).toEqual([
      { weekday: 1, window: { start: h(9), end: h(13) } },
      { weekday: 1, window: { start: h(17), end: h(20) } },
      { weekday: 6, window: { start: h(9), end: h(13) } },
    ]);
  });
  it("rejects overlaps and bad lines", () => {
    expect(() => parseHoursText("Mon 09:00-13:00, 12:00-14:00")).toThrow(/overlapping/);
    expect(() => parseHoursText("Monday 9-1")).toThrow();
    expect(() => parseHoursText("Tue 13:00-09:00")).toThrow(/after start/);
  });
});
