import { describe, expect, it } from "vitest";

import { SALES_TAX_RATE } from "@/lib/launch-calculator";
import { beforeTax, GST, QST, taxOn, withTax } from "@/lib/sales-tax";

describe("TPS et TVQ", () => {
  it("5 % et 9,975 %, le même taux que partout dans le site", () => {
    expect(GST + QST).toBeCloseTo(SALES_TAX_RATE, 10);
    expect(withTax(675)).toBe(776.08);
    expect(withTax(beforeTax(675))).toBe(675);
    expect(taxOn(1000)).toMatchObject({ gst: 50, qst: 99.75 });
  });
});
