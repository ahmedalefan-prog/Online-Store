// Shop profile and the fixed headline numbers. Home and Close-the-day use the same constants on purpose
// (docs/screens.md section 4.1 and 4.8), so the two screens always agree.
import { ean13 } from "./ean";

export const SHOP = {
  name: "بوتیک یاس",
  phone: "021-88001234",
  address: "تهران، خیابان ولیعصر، نرسیده به میدان ونک، پلاک ۱۲۸",
  footer: "کالای فروخته‌شده تا ۷ روز با فاکتور قابل تعویض است.",
  printer: "Xprinter XP-365B",
  pin: "1234",
  openingCash: 1_000_000,
  lastBackup: "1405/09/03",
  overdueBackup: "1405/08/28",
  backupSizeMb: 180,
};

export const HOME = {
  netSales: 5_850_000,
  grossProfit: 2_700_000,
  salesCount: 3,
  registeredToday: 4,
  newOrders: 3,
  lowStock: 7,
  dueCount: 3,
  dueTotal: 1_400_000,
  nextWeekCount: 1,
  nextWeekTotal: 350_000,
};

export const DAY = {
  grossSales: 6_750_000,
  discounts: 450_000,
  returns: 450_000,
  netSales: 5_850_000,
  deliveryFees: 120_000,
  inCash: 2_490_000,
  inCard: 1_260_000,
  inTransfer: 3_270_000,
  refundCash: 450_000,
  expenses: 350_000,
  costOfGoods: 3_150_000,
  grossProfit: 2_700_000,
  netProfit: 2_470_000,
  openingCash: 1_000_000,
  expectedCash: 2_690_000,
  differenceNoNote: 2_640_000,
  closedAt: "21:40",
  pastCloses: [
    { date: "1405/09/07", expected: 3_100_000, counted: 3_100_000, note: "" },
    { date: "1405/09/06", expected: 2_300_000, counted: 2_280_000, note: "خرد" },
    { date: "1405/09/05", expected: 2_750_000, counted: 2_750_000, note: "" },
    { date: "1405/09/04", expected: 2_450_000, counted: 2_450_000, note: "" },
    { date: "1405/09/03", expected: 3_300_000, counted: 3_300_000, note: "" },
  ],
};

export const SCAN_CHIPS = [
  { code: ean13("200000001001"), label: "مانتو کتان مشکی S" },
  { code: ean13("200000001002"), label: "مانتو کتان مشکی M" },
  { code: ean13("200000003005"), label: "شلوار جین ۴۰" },
  { code: ean13("200000007001"), label: "شال ابریشمی قرمز" },
  { code: ean13("200000009999"), label: "بارکد ناشناخته" },
];

export const PRINTERS = ["Xprinter XP-365B", "Gprinter GP-1524D"];
export const CUSTOMER_COUNT = 480;

/** Daily net sales (Toman), oldest first, ending today (1405/09/08). null = shop closed that day (a gap, never a zero). */
export const SALES_30D: (number | null)[] = [
  2_900_000, 3_500_000, 4_200_000, null, 3_100_000, 2_700_000, 3_900_000, 4_800_000, 5_100_000, 3_300_000,
  null, 2_600_000, 3_700_000, 4_400_000, 5_600_000, 3_900_000, 3_000_000, 4_100_000, 4_700_000, 5_300_000,
  3_600_000, 2_900_000, 3_800_000,
  // last 7 days: 2 to 8 Azar; the 8th is today's HOME.netSales
  3_240_000, 4_110_000, 2_830_000, 6_380_000, 5_240_000, 4_600_000, 5_850_000,
];
/** Today's running total by hour (09 to 14:30), Toman. */
export const SALES_TODAY_CUMULATIVE: { hour: string; v: number }[] = [
  { hour: "09:00", v: 0 }, { hour: "10:00", v: 650_000 }, { hour: "11:00", v: 1_450_000 },
  { hour: "12:00", v: 3_100_000 }, { hour: "13:00", v: 4_200_000 }, { hour: "14:30", v: 5_850_000 },
];
/** Yesterday's total (for "more than yesterday"). */
export const SALES_YESTERDAY = 4_600_000;
