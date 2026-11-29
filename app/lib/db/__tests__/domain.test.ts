import fc from "fast-check";
import { describe, expect, it } from "vitest";
import * as domain from "../../domain";

describe("weightedAverage (FR-07)", () => {
  it("spec examples", () => {
    expect(domain.weightedAverage(10, 100_000, 10, 10 * 120_000)).toBe(110_000);
    expect(domain.weightedAverage(-2, 0, 5, 5 * 90_000)).toBe(90_000); // negative stock counts as 0
  });
  it("rounds to whole Toman, not to 10,000 (prototype bug)", () => {
    expect(domain.weightedAverage(3, 1_000_001, 4, 4 * 1_000_010)).toBe(Math.round((3 * 1_000_001 + 4 * 1_000_010) / 7));
    expect(domain.weightedAverage(3, 1_000_001, 4, 4 * 1_000_010) % 10_000).not.toBe(0);
  });
  it("property: integer result between the old average and the new unit cost", () => {
    fc.assert(fc.property(fc.integer({ min: -20, max: 500 }), fc.integer({ min: 0, max: 50_000_000 }), fc.integer({ min: 1, max: 300 }), fc.integer({ min: 1, max: 50_000_000 }), (oh, avg, qty, unit) => {
      const r = domain.weightedAverage(oh, avg, qty, qty * unit);
      expect(Number.isInteger(r)).toBe(true);
      if (oh > 0) expect(r).toBeGreaterThanOrEqual(Math.min(avg, unit));
      if (oh > 0) expect(r).toBeLessThanOrEqual(Math.max(avg, unit));
      if (oh <= 0) expect(r).toBe(unit);
    }));
  });
});

describe("prorate / extra costs / invoice discount", () => {
  it("FR-37 example: extra 100,000 over 600,000/400,000", () => {
    expect(domain.spreadExtraCosts([600_000, 400_000], 100_000)).toEqual([60_000, 40_000]);
  });
  it("property: shares are integers and sum exactly", () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 5_000_000 }), fc.array(fc.integer({ min: 0, max: 9_000_000 }), { minLength: 1, maxLength: 12 }), (amount, w) => {
      const s = domain.prorate(amount, w);
      expect(s.reduce((a, b) => a + b, 0)).toBe(amount);
      expect(s.every((x) => Number.isInteger(x) && x >= 0)).toBe(true);
    }));
  });
  it("NFR-13 property: order total equals an integer reference", () => {
    fc.assert(fc.property(fc.array(fc.record({ qty: fc.integer({ min: 1, max: 9 }), unitPrice: fc.integer({ min: 0, max: 20_000_000 }), d: fc.integer({ min: 0, max: 100 }) }), { minLength: 1, maxLength: 10 }), fc.integer({ min: 0, max: 500_000 }), (ls, fee) => {
      const lines = ls.map((l) => ({ qty: l.qty, unitPrice: l.unitPrice, discount: Math.min(l.d * 1000, l.qty * l.unitPrice) }));
      let ref = 0;
      for (const l of lines) ref += l.qty * l.unitPrice - l.discount;
      expect(domain.orderTotal(lines, 0, fee)).toBe(ref + fee);
      expect(Number.isInteger(domain.orderTotal(lines, 0, fee))).toBe(true);
    }), { numRuns: 10_000 });
  });
  it("percent discount rounds once to whole Toman", () => {
    expect(domain.percentOf(1_234_567, 10)).toBe(123_457);
  });
  it("FR-33 refund: 2 x 500,000 with a 10% invoice discount, return 1 -> 450,000", () => {
    const lines = [{ qty: 2, unitPrice: 500_000, discount: 0 }];
    const [net] = domain.netAfterInvoiceDiscount(lines, 100_000);
    expect(domain.returnRefund(net, 2, 0, 1)).toBe(450_000);
  });
  it("property: refunds of all units add up to the line net, in any order", () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 9_999_999 }), fc.array(fc.integer({ min: 0, max: 1000 }), { minLength: 1, maxLength: 12 }), (qty, net, seed) => {
      let done = 0;
      let sum = 0;
      for (const s of seed) {
        if (done >= qty) break;
        const take = Math.min(qty - done, (s % (qty - done)) + 1);
        sum += domain.returnRefund(net, qty, done, take);
        done += take;
      }
      if (done < qty) sum += domain.returnRefund(net, qty, done, qty - done);
      expect(sum).toBe(net);
    }));
  });
});

describe("installments (FR-28, FR-29)", () => {
  const plan = [1, 2, 3].map((seq) => ({ seq, amount: 400_000, paid: 0 }));
  it("spec example: pay 500,000 -> #1 paid, #2 100,000", () => {
    const r = domain.allocate(plan, 500_000);
    expect(r.next.map((i) => i.paid)).toEqual([400_000, 100_000, 0]);
    expect(r.notes).toEqual([{ seq: 1, amount: 400_000, full: true }, { seq: 2, amount: 100_000, full: false }]);
  });
  it("equal plan: 1,200,000 in 3 = 400,000 due +30/+60/+90 days; remainder goes to the first", () => {
    expect(domain.equalPlan(1_200_000, 3, "2026-11-29")).toEqual([{ amount: 400_000, due: "2026-12-29" }, { amount: 400_000, due: "2027-01-28" }, { amount: 400_000, due: "2027-02-27" }]);
    expect(domain.equalPlan(100, 3, "2026-01-01").map((p) => p.amount)).toEqual([34, 33, 33]);
  });
  it("property: oldest first, no gaps, nothing lost, deallocate reverses", () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 1, max: 900_000 }), { minLength: 1, maxLength: 24 }), fc.integer({ min: 0, max: 30_000_000 }), (amounts, pay) => {
      const inst = amounts.map((amount, i) => ({ seq: i + 1, amount, paid: 0 }));
      const total = amounts.reduce((a, b) => a + b, 0);
      const r = domain.allocate(inst, pay);
      const allocated = r.next.reduce((a, i) => a + i.paid, 0);
      expect(allocated).toBe(Math.min(pay, total));
      expect(r.unallocated).toBe(Math.max(0, pay - total));
      const firstOpen = r.next.findIndex((i) => i.paid < i.amount);
      if (firstOpen >= 0) expect(r.next.slice(firstOpen + 1).every((i) => i.paid === 0)).toBe(true);
      expect(domain.deallocate(r.next, allocated).every((i) => i.paid === 0)).toBe(true);
    }));
  });
});

describe("close the day (A14, FR-45)", () => {
  it("expected cash and next opening", () => {
    expect(domain.expectedCash({ openingCash: 1_000_000, cashIn: 2_490_000, cashRefunds: 450_000, cashExpenses: 350_000, cashPaidToSuppliers: 0 })).toBe(2_690_000);
    expect(domain.expectedCash({ openingCash: 0, cashIn: 0, cashRefunds: 0, cashExpenses: 0, cashPaidToSuppliers: 100, cashFromSupplierReturns: 40 })).toBe(-60);
    expect(domain.nextOpeningCash(3_000_000, 2_000_000)).toBe(1_000_000);
    expect(domain.netProfit(2_700_000, 120_000, 350_000)).toBe(2_470_000);
  });
});

describe("dates and business day (FR-58, FR-46)", () => {
  it("Tehran date across UTC midnight, independent of the phone time zone", () => {
    expect(domain.tehranDate("2026-11-29T20:29:59.999Z")).toBe("2026-11-29");
    expect(domain.tehranDate("2026-11-29T20:30:00.000Z")).toBe("2026-11-30"); // 00:00 Tehran
    expect(domain.tehranDate("2026-11-29T19:30:00.000Z")).toBe("2026-11-29");
    expect(domain.tehranParts("2026-11-29T08:00:00.000Z")).toMatchObject({ hour: 11, minute: 30, hhmm: "1130" });
  });
  it("business date never lands on or before a closed day", () => {
    expect(domain.businessDate("2026-11-29T20:40:00.000Z", null)).toBe("2026-11-30");
    expect(domain.businessDate("2026-11-29T08:00:00.000Z", "2026-11-29")).toBe("2026-11-30");
    expect(domain.businessDate("2026-11-29T08:00:00.000Z", "2026-11-28")).toBe("2026-11-29");
  });
  it("Solar bridge round trip and anchor", () => {
    expect(domain.isoToSolar("2026-11-29")).toBe("1405/09/08");
    expect(domain.solarToIso("1405/09/08")).toBe("2026-11-29");
    expect(domain.solarToIso("1405/08/25")).toBe("2026-11-16");
    fc.assert(fc.property(fc.integer({ min: -400, max: 400 }), (k) => {
      const d = domain.addDaysIso("2026-11-29", k);
      expect(domain.solarToIso(domain.isoToSolar(d))).toBe(d);
    }));
  });
  it("tehranInstant inverts tehranParts", () => {
    expect(domain.tehranParts(domain.tehranInstant("2026-12-01", "23:45")).date).toBe("2026-12-01");
  });
});

describe("normalisation", () => {
  it("search: digits, Arabic/Persian letters, ZWNJ", () => {
    expect(domain.normaliseSearch("كريم")).toBe(domain.normaliseSearch("کریم"));
    expect(domain.normaliseSearch("۰۹۱۲")).toBe("0912");
    expect(domain.normaliseSearch("مانتو‌ کتان")).toBe("مانتو کتان");
  });
  it("phones", () => {
    expect(domain.normalisePhone("09121234567")).toBe("+989121234567");
    expect(domain.normalisePhone("۰۹۱۲۱۲۳۴۵۶۷")).toBe("+989121234567");
    expect(domain.normalisePhone("+98 912 123 4567")).toBe("+989121234567");
    expect(domain.normalisePhone("12")).toBeNull();
    expect(domain.normalisePhone("")).toBeNull();
    expect(domain.displayPhone("+989121234567")).toBe("09121234567");
    expect(domain.phoneKey("+989121234567")).toBe(domain.phoneKey("0912 123 4567"));
  });
});

describe("backupFileName (ADR-004)", () => {
  const t = Date.parse("2026-11-29T11:00:00.000Z"); // 14:30 Tehran
  it("examples from the ADR", () => {
    expect(domain.backupFileName("full", t, "Boutique Yas")).toBe("boutique-yas-full-2026-11-29-1430.zip");
    expect(domain.backupFileName("data_only", Date.parse("2026-11-29T14:45:00.000Z"), "Boutique Yas")).toBe("boutique-yas-data-2026-11-29-1815.zip");
    expect(domain.backupFileName("full", Date.parse("2026-11-29T05:35:00.000Z"), "بوتیک یاس")).toBe("store-full-2026-11-29-0905.zip");
  });
  it("Tehran date across UTC midnight, zero padding, slug rules", () => {
    expect(domain.backupFileName("data", "2026-11-29T21:00:00.000Z", "x")).toBe("x-data-2026-11-30-0030.zip");
    expect(domain.backupFileName("full", "2026-11-29T20:30:00.000Z", "بوتیک")).toBe("store-full-2026-11-30-0000.zip");
    const long = domain.backupFileName("full", t, "The Very Long Boutique Name Of Tehran Fashion");
    expect(long.split("-full-")[0].length).toBeLessThanOrEqual(24);
    expect(long).toMatch(/^[a-z0-9-]+-full-\d{4}-\d{2}-\d{2}-\d{4}\.zip$/);
    expect(domain.backupFileName("full", t, "بوتیک ۱۲۳")).toMatch(/^store-/);
    expect(domain.backupFileName("full", t, "  --Yas!! ")).toMatch(/^yas-full/);
  });
});

describe("PIN rules (SEC-01, SEC-02)", () => {
  it("exactly 4 digits in any digit system", () => {
    expect(domain.normalisePin("1234")).toBe("1234");
    expect(domain.normalisePin("۱۲۳۴")).toBe("1234");
    expect(domain.normalisePin("١٢٣٤")).toBe("1234");
    for (const bad of ["123", "12345", "12a4", "", "١٢٣"]) expect(domain.normalisePin(bad)).toBeNull();
  });
  it("back-off schedule: 5 wrong -> 30 s, doubling, 15 min cap", () => {
    expect([1, 2, 3, 4].map(domain.lockoutSeconds)).toEqual([0, 0, 0, 0]);
    expect([5, 6, 7, 8, 9, 10, 11, 50].map(domain.lockoutSeconds)).toEqual([30, 60, 120, 240, 480, 900, 900, 900]);
  });
});

describe("DomainError / assertInt", () => {
  it("rejects fractions and out-of-range numbers", () => {
    expect(() => domain.assertInt(1.5, "x")).toThrow(domain.DomainError);
    expect(() => domain.assertInt(-1, "x", { min: 0 })).toThrow(/>= 0/);
    expect(() => domain.assertInt(11, "x", { max: 10 })).toThrow(/<= 10/);
    expect(() => domain.assertInt(5, "x", { min: 0, max: 10 })).not.toThrow();
  });
});
