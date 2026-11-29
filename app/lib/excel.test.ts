import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { buildXlsx, colName, readXlsx } from "./excel";

describe("xlsx writer and reader", () => {
  it("round-trips text, numbers, Persian text, markup characters and gaps", () => {
    const rows = [["نام", "دسته", "سایز", "قیمت"], ["کت <کتان> & \"آستردار\"", "مانتو", "M", 3_400_000], ["", "x", null, 5]];
    expect(readXlsx(buildXlsx(rows))).toEqual([["نام", "دسته", "سایز", "قیمت"], ["کت <کتان> & \"آستردار\"", "مانتو", "M", "3400000"], ["", "x", "", "5"]]);
  });
  it("names columns like Excel", () => {
    expect([0, 25, 26, 27, 701, 702].map(colName)).toEqual(["A", "Z", "AA", "AB", "ZZ", "AAA"]);
  });
  it("reads shared strings as written by Excel", () => {
    const zip = zipSync({
      "xl/sharedStrings.xml": strToU8(`<sst><si><t>کیف</t></si><si><r><t>a</t></r><r><t>b</t></r></si></sst>`),
      "xl/worksheets/sheet1.xml": strToU8(`<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row></sheetData></worksheet>`),
    });
    expect(readXlsx(zip)).toEqual([["کیف", "", "ab"]]);
  });
  it("rejects files that are not xlsx", () => {
    expect(() => readXlsx(strToU8("hello"))).toThrow("not_xlsx");
    expect(() => readXlsx(zipSync({ "a.txt": strToU8("x") }))).toThrow("not_xlsx");
  });
});
