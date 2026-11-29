/** Appends the EAN-13 check digit to 12 digits. Every fixture barcode goes through this so scanners and label printers accept it. */
export function ean13(base12: string): string {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(base12[i]) * (i % 2 ? 3 : 1);
  return base12 + String((10 - (sum % 10)) % 10);
}
