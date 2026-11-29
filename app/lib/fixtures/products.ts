import type { Category, Product, Variant } from "../types";
import { ean13 } from "./ean";

export const CATEGORIES: Category[] = [
  { id: "cat-manto", name: "مانتو", system: "letters", sizes: ["S", "M", "L", "XL"] },
  { id: "cat-pants", name: "شلوار", system: "numbers", sizes: ["36", "38", "40", "42", "44", "46"] },
  { id: "cat-blouse", name: "بلوز", system: "letters", sizes: ["S", "M", "L", "XL"] },
  { id: "cat-dress", name: "لباس مجلسی", system: "letters", sizes: ["S", "M", "L"] },
  { id: "cat-shoes", name: "کفش", system: "numbers", sizes: ["36", "37", "38", "39", "40", "41"] },
  { id: "cat-scarf", name: "شال و روسری", system: "free", sizes: ["فری‌سایز"] },
  { id: "cat-bag", name: "کیف و اکسسوری", system: "free", sizes: ["فری‌سایز"] },
];

export const vid = (productId: string, size: string, color: string) => `${productId}:${size}:${color}`;

// [id, name, category, price, avgCost, sizes (null = all of the category), colours]
type Row = [string, string, string, number, number, string[] | null, string[]];
const SPEC: Row[] = [
  ["p-001", "مانتو کتان یقه‌دار", "cat-manto", 2_850_000, 1_650_000, null, ["مشکی", "کرمی", "سرمه‌ای"]],
  ["p-002", "مانتو لینن جلوباز", "cat-manto", 3_200_000, 1_900_000, null, ["زیتونی", "بژ"]],
  ["p-003", "شلوار جین مام‌استایل", "cat-pants", 2_100_000, 1_200_000, null, ["آبی روشن", "مشکی"]],
  ["p-004", "شلوار پارچه‌ای راسته", "cat-pants", 1_750_000, 980_000, ["36", "38", "40", "42", "44"], ["مشکی", "طوسی"]],
  ["p-005", "بلوز حریر آستین‌بلند", "cat-blouse", 1_350_000, 720_000, null, ["سفید", "شیری", "سبز نعنایی"]],
  ["p-006", "پیراهن مجلسی ساتن", "cat-dress", 4_900_000, 2_800_000, null, ["زمردی", "مشکی"]],
  ["p-007", "شال ابریشمی گل‌دار", "cat-scarf", 800_000, 430_000, null, ["قرمز", "آبی", "سبز"]],
  ["p-008", "روسری نخی ساده", "cat-scarf", 450_000, 230_000, null, ["مشکی", "سرمه‌ای", "خاکستری", "کرمی"]],
  ["p-009", "کیف دوشی چرم مصنوعی", "cat-bag", 1_950_000, 1_050_000, null, ["مشکی", "قهوه‌ای"]],
  ["p-010", "کفش کتانی سفید", "cat-shoes", 3_400_000, 2_000_000, null, ["سفید"]],
  ["p-011", "صندل پاشنه‌دار", "cat-shoes", 2_750_000, 1_500_000, ["36", "37", "38", "39", "40"], ["مشکی", "نقره‌ای"]],
  ["p-012", "گردنبند آبکاری طلا", "cat-bag", 390_000, 160_000, null, ["طلایی"]],
  ["p-013", "ست شال و دستکش زمستانی", "cat-bag", 620_000, 330_000, null, ["طوسی", "آجری"]],
  ["p-014", "کاپشن کوتاه پفی", "cat-manto", 5_200_000, 3_100_000, null, ["شیری", "مشکی"]],
  ["p-015", "مانتو جین دکمه‌دار", "cat-manto", 2_650_000, 1_500_000, null, ["آبی", "مشکی"]],
  ["p-016", "شلوار کتان بگ", "cat-pants", 1_890_000, 1_050_000, null, ["کرمی", "زیتونی"]],
  ["p-017", "بلوز یقه‌ایل", "cat-blouse", 1_150_000, 600_000, null, ["مشکی", "سفید"]],
  ["p-018", "روسری ساتن", "cat-scarf", 690_000, 350_000, null, ["صورتی", "سرمه‌ای", "شیری"]],
  ["p-019", "کفش کالج", "cat-shoes", 2_950_000, 1_700_000, ["37", "38", "39", "40"], ["قهوه‌ای", "مشکی"]],
  ["p-020", "پیراهن مجلسی کرپ", "cat-dress", 4_200_000, 2_400_000, null, ["سرمه‌ای", "زرشکی"]],
  ["p-021", "مانتو اسپرت پفی", "cat-manto", 3_650_000, 2_100_000, null, ["شیری", "سبز"]],
  ["p-022", "شلوار مام‌فیت سفید", "cat-pants", 1_950_000, 1_080_000, null, ["سفید"]],
  ["p-023", "بلوز کرپ ساده", "cat-blouse", 990_000, 520_000, null, ["مشکی", "شیری", "آبی"]],
  ["p-024", "شال نخی بافت", "cat-scarf", 540_000, 270_000, null, ["طوسی", "خردلی"]],
  ["p-025", "کیف دستی چرم", "cat-bag", 3_100_000, 1_750_000, null, ["مشکی", "عسلی"]],
  ["p-026", "ست دستبند و گوشواره", "cat-bag", 480_000, 210_000, null, ["طلایی", "نقره‌ای"]],
  ["p-027", "کفش تخت چرم", "cat-shoes", 2_450_000, 1_350_000, ["36", "37", "38", "39", "40"], ["کرمی", "مشکی"]],
  ["p-028", "مانتو مخمل کبریتی", "cat-manto", 4_450_000, 2_600_000, null, ["مشکی", "سبز"]],
  ["p-029", "شلوار لی راسته", "cat-pants", 1_980_000, 1_100_000, null, ["آبی تیره"]],
  ["p-030", "بلوز لینن", "cat-blouse", 1_450_000, 780_000, null, ["بژ", "سفید"]],
  ["p-031", "پیراهن مجلسی تور", "cat-dress", 5_200_000, 3_000_000, null, ["صورتی", "مشکی"]],
  ["p-032", "روسری حریر چاپ‌دار", "cat-scarf", 580_000, 290_000, null, ["قرمز", "آبی"]],
  ["p-033", "کوله‌پشتی شهری", "cat-bag", 1_650_000, 900_000, null, ["مشکی", "طوسی"]],
  ["p-034", "کفش اسپرت", "cat-shoes", 3_850_000, 2_300_000, null, ["سفید", "طوسی"]],
  ["p-035", "مانتو کرپ بلند", "cat-manto", 3_050_000, 1_750_000, null, ["مشکی", "سرمه‌ای"]],
  ["p-036", "شلوار جذب", "cat-pants", 1_250_000, 650_000, null, ["مشکی"]],
  ["p-037", "بلوز بافت", "cat-blouse", 1_390_000, 740_000, null, ["شیری", "قهوه‌ای"]],
  ["p-038", "شال پشمی", "cat-scarf", 760_000, 390_000, null, ["طوسی", "آجری"]],
  ["p-039", "کمربند چرم", "cat-bag", 390_000, 180_000, null, ["مشکی", "قهوه‌ای"]],
  ["p-040", "جوراب فانتزی ست ۳ جفت", "cat-bag", 420_000, 190_000, null, ["مخلوط"]],
];

// p-001 matrix: [onHand, reserved] per colour then size (S M L XL), docs/screens.md 4.2
const P001: Record<string, [number, number][]> = {
  "مشکی": [[3, 0], [5, 1], [3, 2], [0, 0]],
  "کرمی": [[2, 0], [4, 0], [2, 0], [1, 0]],
  "سرمه‌ای": [[1, 0], [3, 0], [4, 0], [2, 0]],
};
const BARCODES: Record<string, string> = {
  [vid("p-001", "S", "مشکی")]: ean13("200000001001"),
  [vid("p-001", "M", "مشکی")]: ean13("200000001002"),
  [vid("p-001", "L", "مشکی")]: ean13("200000001003"),
  [vid("p-003", "40", "آبی روشن")]: ean13("200000003005"),
  [vid("p-007", "فری‌سایز", "قرمز")]: ean13("200000007001"),
};

function build(row: Row, pn: number): Product {
  const [id, name, categoryId, price, avgCost, sizesOpt, colors] = row;
  const cat = CATEGORIES.find((c) => c.id === categoryId)!;
  const sizes = sizesOpt ?? cat.sizes;
  const variants: Variant[] = [];
  let vi = 0;
  colors.forEach((color, ci) => {
    sizes.forEach((size, si) => {
      const key = vid(id, size, color);
      vi++;
      let onHand = 4 + ((pn * 7 + si * 3 + ci * 5) % 6);
      let reserved = 0;
      let threshold = 2;
      if (id === "p-001") {
        [onHand, reserved] = P001[color][si];
        if (color === "کرمی" && size === "S") threshold = 1; // 2 in stock: not flagged low (spec lists 7 low variants)
        if (color === "مشکی" && size === "XL") threshold = 0;
      }
      if (id === "p-007" && color === "قرمز") { onHand = 3; reserved = 1; }
      if (id === "p-003" && color === "مشکی" && size === "46") onHand = 2;
      if (id === "p-003" && color === "آبی روشن" && size === "40") { onHand = 5; reserved = 1; }
      if (id === "p-002" && color === "زیتونی" && size === "M") { onHand = 4; reserved = 1; }
      if (id === "p-005" && color === "سفید" && size === "M") { onHand = 5; reserved = 1; }
      variants.push({
        id: key,
        productId: id,
        size,
        color,
        barcode: BARCODES[key] ?? ean13(`2000009${String(pn).padStart(2, "0")}${String(vi).padStart(3, "0")}`),
        onHand,
        reserved,
        threshold,
      });
    });
  });
  return { id, name, categoryId, price, avgCost, colors, sizes, defaultThreshold: 2, variants };
}

export const PRODUCTS: Product[] = SPEC.map((r, i) => build(r, i + 1));
export const UNKNOWN_BARCODE = ean13("200000009999");
