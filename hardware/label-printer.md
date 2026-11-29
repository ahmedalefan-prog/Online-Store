# Label printer — selection and integration

Status: **proposal for the Phase 3 gate** (not yet approved). Author: hardware-engineer. Research date: **2026-11-29**.
Covers HW-01, HW-02, FR-51, FR-52, FR-53, NFR-04, NFR-09 in `docs/requirements.md`.

> **Sourcing note.** Iranian shop pages (Digikala, Torob, Emalls, Technolife, Basalam, Zoomit) could not be opened from the research environment (their robots.txt was unreachable). Their **listings were found through search results only**, so Iranian prices are **not recorded** and stock is **UNVERIFIED**. The Xprinter manufacturer site (xprintertech.com) was also unreachable, so Xprinter specs come from reseller/manual pages and are marked as such. Every value without a link is marked `UNVERIFIED`.

---

## 1. Requirements

| # | Requirement | Value | Source / reason |
|---|---|---|---|
| R1 | Label size | 40 × 30 mm (width across the head × length along feed); printer must accept ≥ 40 mm media | PROJECT_STATE round 6; FR-51 |
| R2 | Label size range (future-proof) | 25–60 mm width, 20–40 mm length | Engineering choice, so a later 50 × 30 or 30 × 20 tag does not need a new printer |
| R3 | Resolution | ≥ 203 dpi (8 dots/mm) → 40 × 30 mm = 320 × 240 dots | 203 dpi = 8 dots/mm per [TSC Alpha-2R page](https://usca.tscprinters.com/en/products/alpha-series-2-inch-performance-mobile-printer); 40 mm × 8 = 320, 30 mm × 8 = 240 |
| R4 | Print method | Direct thermal (no ribbon) | Owner brief; see section 4.1 for when thermal transfer is better |
| R5 | Bluetooth | Bluetooth **Classic SPP** preferred (simple byte stream, bonded MAC reconnect for HW-02); BLE acceptable if the vendor documents the GATT write characteristic | Section 5 |
| R6 | Command language | Open, published: **TSPL** (first choice), CPCL, ZPL or ESC/POS — with a **raster bitmap command** | Persian text is rendered in the app as a 1-bit image; printer fonts are not used |
| R7 | Media sensor | **Gap (transmissive) sensor** for die-cut labels; black-mark optional | 40 × 30 die-cut gap labels are the common local stock |
| R8 | Power | Mains desktop or battery portable — both acceptable. Battery is a plus during power cuts | Shop counter use |
| R9 | Roll core | 25.4 mm (1") for desktop; 12.7 mm (0.5") typical for portable | Section 4 |
| R10 | Availability | Buyable in Iran; buyable in Iraq as fallback | Owner brief |
| R11 | Throughput | 20 labels ≤ 60 s once connected | NFR-09 |

---

## 2. Candidates compared

| | **A. Xprinter XP-365B (USB + Bluetooth variant)** | **B. Xprinter XP-P323B** | **C. TSC Alpha-2R** | **D. Zebra ZD411d + Bluetooth option** | **E. Niimbot B21 / Phomemo M110 / M221 class** |
|---|---|---|---|---|---|
| Type | Desktop, mains | Portable, battery | Portable, battery | Desktop, mains | Pocket, battery |
| Resolution | 203 dpi ([Elryan](https://www.elryan.com/en/xprinter-xp365b-label-printer-black-1058916.html); [manual](https://manuals.plus/ae/1005002408817934)) | 203 dpi ([pos.by](https://www.pos.by/catalog/printery-etiketok/mobilnyy-printer-etiketok-xprinter-xp-p323b-usb-bluetooth.php)) | 203 dpi ([TSC](https://usca.tscprinters.com/en/products/alpha-series-2-inch-performance-mobile-printer)) | 203 dpi std, 300 optional ([Zebra spec sheet](https://zebra.com/content/dam/zebra_dam/en/spec-sheets/zd411-spec-sheet-en-us.pdf)) | UNVERIFIED (not researched in depth) |
| Max print width / media width | 76 mm / 20–82 mm ([Elryan](https://www.elryan.com/en/xprinter-xp365b-label-printer-black-1058916.html)) | 72 mm / 20–76 mm ([pos.by](https://www.pos.by/catalog/printery-etiketok/mobilnyy-printer-etiketok-xprinter-xp-p323b-usb-bluetooth.php)) | 48 mm / max 58 mm ([TSC](https://usca.tscprinters.com/en/products/alpha-series-2-inch-performance-mobile-printer)) | 56 mm / 15–60 mm ([Zebra](https://zebra.com/content/dam/zebra_dam/en/spec-sheets/zd411-spec-sheet-en-us.pdf)) | — |
| Roll OD / core | OD ≤ 82 mm ([ATC](https://atcglobal.pk/product/xprinter-xp-365b-bluetooth-thermal-label-printer/), [manual](https://manuals.plus/ae/1005002344329322)); core **UNVERIFIED** (25.4 mm expected) | OD 50 mm ([pos.by](https://www.pos.by/catalog/printery-etiketok/mobilnyy-printer-etiketok-xprinter-xp-p323b-usb-bluetooth.php)); core **UNVERIFIED** | OD 50 mm; core not stated ([TSC datasheet 2025-02-20](https://fs.tscprinters.com/en/dl/3/3552)) | OD ≤ 127 mm; core 12.7 and 25.4 mm std ([Zebra](https://zebra.com/content/dam/zebra_dam/en/spec-sheets/zd411-spec-sheet-en-us.pdf)) | — |
| Media sensor | **UNVERIFIED** (manual silent) | Gap + black mark + cover ([pos.by](https://www.pos.by/catalog/printery-etiketok/mobilnyy-printer-etiketok-xprinter-xp-p323b-usb-bluetooth.php)) | **Reflective only** — "receipt paper, bline receipt paper & selected label" ([TSC datasheet](https://fs.tscprinters.com/en/dl/3/3552)) | Movable reflective + multi-position gap ([Zebra](https://zebra.com/content/dam/zebra_dam/en/spec-sheets/zd411-spec-sheet-en-us.pdf)) | — |
| Bluetooth | Present on USB+BT variant; version and Classic/BLE **UNVERIFIED**; default PIN 0000 ([manual](https://manuals.plus/ae/1005002344329322)) | Present; version **UNVERIFIED** | MFi Bluetooth 5.0, factory option; Classic/BLE not stated ([TSC datasheet](https://fs.tscprinters.com/en/dl/3/3552)) | Optional dual radio Wi-Fi 5 + Bluetooth 4.1 (or Wi-Fi 6 + BT 5.3); BLE 5 standard **for setup only** ([Zebra](https://zebra.com/content/dam/zebra_dam/en/spec-sheets/zd411-spec-sheet-en-us.pdf)) | BLE, vendor app |
| Command language | TSPL (labels) + ESC/POS (receipts) ([Elryan](https://www.elryan.com/en/xprinter-xp365b-label-printer-black-1058916.html), [ATC](https://atcglobal.pk/product/xprinter-xp-365b-bluetooth-thermal-label-printer/)) | TSPL, EPL, ZPL, DPL, CPCL, ESC/POS ([pos.by](https://www.pos.by/catalog/printery-etiketok/mobilnyy-printer-etiketok-xprinter-xp-p323b-usb-bluetooth.php)); the made-in-china listing names only ESC/POS ([listing](https://xprinterglobal.en.made-in-china.com/product/gQWRArJcFfpC/China-Xprinter-XP-P323B-Bluetooth-USB-Wireless-Mobile-Label-Printing-80mm-Thermal-Receipt-Portable-Printer.html)) → **confirm TSPL on the unit** | TSPL-EZ (EPL2/ZPL2 emulation), ESC-POS, CPCL ([TSC datasheet](https://fs.tscprinters.com/en/dl/3/3552)) | ZPL II, EPL 2, XML, ZBI, PDF Direct ([Zebra](https://zebra.com/content/dam/zebra_dam/en/spec-sheets/zd411-spec-sheet-en-us.pdf)) | **Proprietary** — no vendor-published command reference found; only community reverse-engineered libraries such as [niimprint](https://github.com/Orhideous/niimprint) ("Supports D11/B21/B1") |
| Raster support | TSPL `BITMAP` ([TSPL manual pp. 67–69](https://fs.tscprinters.com/system/files/31-0000001-00_tspl_tspl2_programming_3_0.pdf)); support on this unit UNVERIFIED until tested | TSPL `BITMAP` / CPCL `EG` / ESC/POS `GS v 0` (by language list) | TSPL `BITMAP` | ZPL `^GF` (UNVERIFIED page ref) | Yes, but only via reverse-engineered protocol |
| Speed | Up to 127 mm/s labels ([Elryan](https://www.elryan.com/en/xprinter-xp365b-thermal-label-printer-adjustable-width-up-to-82mm-127mms-speed-black-1838755.html)) | 70 mm/s ([pos.by](https://www.pos.by/catalog/printery-etiketok/mobilnyy-printer-etiketok-xprinter-xp-p323b-usb-bluetooth.php)) | 102 mm/s ([TSC](https://usca.tscprinters.com/en/products/alpha-series-2-inch-performance-mobile-printer)) | 152 mm/s at 203 dpi ([Zebra](https://zebra.com/content/dam/zebra_dam/en/spec-sheets/zd411-spec-sheet-en-us.pdf)) | — |
| Power | DC 24 V / 2.5 A adapter ([Elryan](https://www.elryan.com/en/xprinter-xp365b-thermal-label-printer-adjustable-width-up-to-82mm-127mms-speed-black-1838755.html)) | 2500 mAh battery ([pos.by](https://www.pos.by/catalog/printery-etiketok/mobilnyy-printer-etiketok-xprinter-xp-p323b-usb-bluetooth.php)) | 1620 mAh, 7.4 V Li-ion ([TSC datasheet](https://fs.tscprinters.com/en/dl/3/3552)) | Mains | Battery |
| Iran availability | Xprinter brand listed on [Torob](https://torob.com/browse/926/%D9%BE%D8%B1%DB%8C%D9%86%D8%AA%D8%B1-%D8%AD%D8%B1%D8%A7%D8%B1%D8%AA%DB%8C-%D9%88-%D9%84%DB%8C%D8%A8%D9%84-%D8%B2%D9%86/b/5253/xprinter-%D8%A7%DB%8C%DA%A9%D8%B3-%D9%BE%D8%B1%DB%8C%D9%86%D8%AA%D8%B1/) and [Digikala brand page](https://www.digikala.com/brand/xprinter/); this exact model + BT variant **UNVERIFIED**; price not obtained | Not found in Iranian search results — **UNVERIFIED** | TSC brand listed on [Torob](https://torob.com/browse/926/%D9%BE%D8%B1%DB%8C%D9%86%D8%AA%D8%B1-%D8%AD%D8%B1%D8%A7%D8%B1%D8%AA%DB%8C-%D9%88-%D9%84%DB%8C%D8%A8%D9%84-%D8%B2%D9%86/b/4523/tsc-%D8%AA%DB%8C-%D8%A7%D8%B3-%D8%B3%DB%8C/); only the older **Alpha-3R** found ([Torob](https://torob.com/p/43e735f2-ba02-4226-b288-2f8c372a0a14/%D9%84%DB%8C%D8%A8%D9%84-%D9%BE%D8%B1%DB%8C%D9%86%D8%AA%D8%B1-%D9%82%D8%A7%D8%A8%D9%84-%D8%AD%D9%85%D9%84-%D8%AA%DB%8C-%D8%A7%D8%B3-%D8%B3%DB%8C-alpha-3r/)), which TSC lists as discontinued ([TSC LATAM](https://latam.tscprinters.com/en/products/alpha-3r-performance-mobile-printers)); Alpha-2R **UNVERIFIED** | Zebra desktop (ZD421) listed on [Emalls](https://emalls.ir/%d9%85%d8%b4%d8%ae%d8%b5%d8%a7%d8%aa_Desktop-Printer-Zebra-ZD421~id~17243080); ZD411d + BT **UNVERIFIED**; US brand → grey import, no official warranty in Iran (UNVERIFIED) | Widely listed: Niimbot B21 ([Torob](https://torob.com/p/6511ca2e-16e9-4501-850c-1356d93cbbbd/%D9%BE%D8%B1%DB%8C%D9%86%D8%AA%D8%B1-%D9%84%DB%8C%D8%A8%D9%84-%D8%B2%D9%86-%D9%86%DB%8C%D9%85%D8%A8%D8%A7%D8%AA-%D9%85%D8%AF%D9%84-b21-%D8%AD%D8%B1%D8%A7%D8%B1%D8%AA%DB%8C-%D9%82%D8%A7%D8%A8%D9%84-%D8%AD%D9%85%D9%84/), [Basalam](https://basalam.com/elirosa/product/52729845)), Phomemo M110 ([Basalam](https://basalam.com/kingzon/product/11728850)), Phomemo M221 ([Technolife](https://www.technolife.com/product-313663/پرینتر-حرارتی-فومیمو-مدل-m221)) |
| Iraq availability | **Elryan (Baghdad)**: 141,300 IQD — **USB + LAN variant, no Bluetooth** ([page](https://www.elryan.com/en/xprinter-xp365b-thermal-label-printer-adjustable-width-up-to-82mm-127mms-speed-black-1838755.html)); second listing 133,750 IQD, out of stock, variant unclear ([page](https://www.elryan.com/en/xprinter-xp365b-label-printer-black-1058916.html)). Prices as found 2026-11-29 | Sold in the region (Egypt, Lebanon, UAE: [btech](https://btech.com/en/p/xprinter-xp-p323b-portable-thermal-barcode-and-receipt-printer-grey-blue), [ezonelb](https://ezonelb.com/product/portable-bluetooth-printer-xp-p323b-barcode-receipt-printer/), [neotech.ae](https://neotech.ae/products/xprinter-xp-p323b-receipt-label-printer)); Iraq shop **UNVERIFIED** | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| Pros | Cheapest open-protocol desktop; TSPL; large roll; 127 mm/s; same brand easy to service locally | Battery (works in power cuts); gap sensor documented; wide language set; can sit anywhere | Tier-1 brand; TSC publishes its TSPL manual; BT 5.0; 2025 datasheet | Tier-1, best-documented; gap + black-mark sensors; 127 mm roll; Android SDK (Link-OS) | Cheap, everywhere |
| Cons | Bluetooth details undocumented; variant confusion (many sold **without** BT); 76 mm head for a 40 mm label means the label must be positioned (see pitfalls) | Small 50 mm roll (≈ 300 labels); language list from a reseller only | Reflective sensor only → **gap labels not confirmed**; 48 mm max print; Iran stock not found | 3–5× the price (UNVERIFIED); grey market in Iran; ZPL means a second driver | Closed protocol; firmware updates can change it; many use RFID-tagged vendor rolls |
| Risk | **Medium** (spec gaps, closed by a bench test) | **Medium** | **Medium-high** (sensor + availability) | **Low technical / high procurement** | **High — reject** |

---

## 3. Recommendation

### Primary: **Xprinter XP-365B, "USB + Bluetooth" variant**
Why:
1. **Open protocol.** TSPL for labels ([Elryan](https://www.elryan.com/en/xprinter-xp365b-label-printer-black-1058916.html)), which TSC documents publicly, raster command included ([TSPL manual, BITMAP pp. 67–69](https://fs.tscprinters.com/system/files/31-0000001-00_tspl_tspl2_programming_3_0.pdf)). Persian text goes as a bitmap, so printer fonts never matter.
2. **Fits the shop.** Desktop, mains, 127 mm/s, roll up to 82 mm OD → about 800 labels per roll (section 4), which suits batch printing after a supplier purchase (FR-40).
3. **Easy to buy.** Xprinter is the most widely sold budget label brand in both markets (Torob/Digikala brand pages; Elryan in Baghdad). If it breaks, a replacement can be found the same week.
4. **Proportionate.** Not an industrial printer; the 40 × 30 job does not need more.

**Buy-time condition (must check):** the box/listing must say **Bluetooth** (or "USB+BT"). Elryan's current listing is USB + LAN only, so it **will not work** from the phone.

### Alternative: **Xprinter XP-P323B** (portable, battery)
Pick this one instead if **power cuts** at the shop are common or the owner wants to print in the stockroom: it has a 2500 mAh battery and a documented gap sensor ([pos.by](https://www.pos.by/catalog/printery-etiketok/mobilnyy-printer-etiketok-xprinter-xp-p323b-usb-bluetooth.php)). It speaks the same TSPL, so **the app's printer driver is shared** with the primary, and the owner can own both. Trade-off: small rolls (≈ 300 labels) and 70 mm/s.

### Upgrade path (only if Xprinter fails the bench test)
**Zebra ZD411d with the Bluetooth option.** It is the best documented candidate (gap sensor, 12.7/25.4 mm cores, ZPL, [spec sheet](https://zebra.com/content/dam/zebra_dam/en/spec-sheets/zd411-spec-sheet-en-us.pdf)), but in Iran it is a grey import and it needs a ZPL driver. The Bluetooth radio is an option; the standard BLE is for setup only, so the order must include the "dual radio" configuration.

**TSC Alpha-2R:** do not choose it for die-cut gap labels until TSC confirms gap support. Its datasheet lists a reflective sensor only and "selected label" ([TSC](https://fs.tscprinters.com/en/dl/3/3552)).

### Reject: Niimbot / Phomemo / "pocket label maker" class
These are the printers most visible in Iranian marketplaces. For Niimbot, no vendor protocol document was found; only community reverse-engineering exists ([niimprint](https://github.com/Orhideous/niimprint)). A firmware update can break the app without warning. Phomemo protocol status: UNVERIFIED (not researched). Sellers often present them as "label printers", so the owner should be told **not** to buy one as a substitute.

### Bench test before the design is frozen (closes the UNVERIFIED items)
Once one unit is bought, run these and record the results here:
1. Android → Settings → Bluetooth: does it pair as a Classic device (SPP)? Record the name and PIN.
2. Send the TSPL test in section 5.3 over a generic SPP terminal app. Check that `BITMAP` prints and whether bit `1` prints white or black.
3. Gap calibration (`GAPDETECT` or the feed-button procedure) with 40 × 30 gap labels: 10 labels print without drift.
4. Scan 20 printed labels with the app's scanner (NFR-04) and time 20 labels (NFR-09).
5. Power-cycle the printer 5 times and print without re-pairing (HW-02).

---

## 4. Labels to buy

| Item | Spec | Note |
|---|---|---|
| Size | **40 × 30 mm**, 1 label across ("یک ردیفه") | 40 mm across the head, 30 mm along feed |
| Material | **Direct thermal paper**, top-coated ("کاغذی حرارتی" / "direct thermal top-coated") | Top coat resists scratches and fingerprints better (UNVERIFIED; check the supplier sheet) |
| Separation | **Die-cut with gap**, gap 2–3 mm (UNVERIFIED typical; measure and set `GAP` to match) | Primary and alternative both use a gap sensor (alternative confirmed, primary UNVERIFIED) |
| Liner width | ≈ 42–44 mm (label + 1–2 mm margins) | Within 20–82 mm (XP-365B) and 20–76 mm (XP-P323B) |
| Core — desktop XP-365B | **25.4 mm (1")** | Common size for 1-inch desktop rolls; printer core size UNVERIFIED, confirm at purchase |
| Labels per roll — XP-365B | **≤ 800** (buy 500–800) | Calculation below |
| Core — portable XP-P323B | **12.7 mm (0.5")** UNVERIFIED | Check with the seller |
| Labels per roll — XP-P323B | **≤ 300** | Calculation below |
| Wind | Labels outside (face out) | UNVERIFIED for both printers; check the loading diagram |
| Thermal transfer? | Not needed for price tags kept indoors for months. Direct-thermal labels darken with heat or sunlight and fade over long periods (general property, UNVERIFIED). For window displays or tags kept more than a year, a thermal-transfer printer with a wax ribbon would be better, which neither Xprinter model supports | Revisit only if tags fade in the shop |

**Roll capacity calculation** (formula: roll OD = √(core² + 4·L·t/π), where L = label pitch × count and t = label + liner thickness). This is hand arithmetic, because `electrical-calcs/calc.py` has no roll-capacity command (see "Skill gaps"):
- Pitch = 30 mm + 2 mm gap = 32 mm. t = 0.15 mm (**UNVERIFIED** assumption; TSC allows labels up to 0.14 mm ([TSC datasheet](https://fs.tscprinters.com/en/dl/3/3552)), so 0.15 mm with liner is a reasonable upper estimate).
- 1000 labels, 25.4 mm core: L = 32,000 mm → OD = √(645 + 6,112) = **82.2 mm**, which is at or over the 82 mm limit. **Do not buy 1000-label rolls for the XP-365B.**
- 800 labels: L = 25,600 mm → OD = √(645 + 4,889) = **74.4 mm**, OK.
- XP-P323B, 50 mm OD, 12.7 mm core: L_max = (2,500 − 161)·π / (4·0.15) = 12,247 mm → **≈ 380 labels**. Buy ≤ 300 for margin.

---

## 5. Integration notes for the mobile developer

### 5.1 Protocol
- Use **TSPL** for both Xprinter models (and any TSC printer later). Reference: [TSPL/TSPL2 Programming Manual v3.0](https://fs.tscprinters.com/system/files/31-0000001-00_tspl_tspl2_programming_3_0.pdf): `SIZE` pp. 1–2, `GAP` pp. 3–5, `DENSITY` p. 16 (0–15, default 8), `DIRECTION` p. 17, `CLS` p. 26 (after `SIZE`), `PRINT m,n` p. 31, `BITMAP` pp. 67–69.
- Write the driver behind an interface (`LabelPrinter.print(labelBitmap, copies)`) so a ZPL (`^GF`) or ESC/POS (`GS v 0`) back end can be added for the upgrade path without touching the screens.

### 5.2 Connection: Classic SPP, through a small in-house Capacitor plugin
- Budget Xprinter units are usually Classic SPP (UNVERIFIED for these models; the bench test confirms it). SPP gives a plain byte stream and a stable MAC address. HW-02 then becomes simple: store the bonded MAC, call `createRfcommSocketToServiceRecord(SPP UUID 00001101-0000-1000-8000-00805F9B34FB)`, connect without discovery. Android API names and UUID are from Android docs (not fetched in this session, UNVERIFIED).
- **`@capacitor-community/bluetooth-le` is BLE only** and will not see an SPP-only printer.
- Existing community SPP plugins are small and thinly maintained. For example, `@kduma-autoid/capacitor-bluetooth-printer` exposes `print({ data })` taking a **string** ([README](https://cdn.jsdelivr.net/npm/@kduma-autoid/capacitor-bluetooth-printer@0.2.1/README.md)), which is unsafe for binary bitmap bytes. **Recommendation:** write a ~150-line Kotlin plugin (Kotlin source under `app/android/app/src/main/java/<appId path>/plugins/`, registered in `MainActivity`; only its TypeScript wrapper `printer.ts` lives in `app/lib/native/`, see ADR-007) with `listBonded()`, `connect(mac)`, `write(base64Bytes)` (chunked, e.g. 512–4096 B per write, UNVERIFIED optimum), `disconnect()`, and connection-state events. Run it on a background thread.
- Permissions: Android 12+ needs `BLUETOOTH_CONNECT` (and `BLUETOOTH_SCAN` only if discovering); Android 10–11 needs legacy `BLUETOOTH`/`BLUETOOTH_ADMIN` (+ location for discovery). From Android docs, UNVERIFIED in this session. Minimum OS is Android 10 (NFR-17).
- If the bench test shows the unit is **BLE-only**, use `@capacitor-community/bluetooth-le`. Find the writable characteristic (vendor-specific, UNVERIFIED), write in MTU-sized chunks with write-with-response, and expect slower transfers.

### 5.3 Label job (TSPL, one label type, N copies)
```
SIZE 40 mm,30 mm
GAP 2 mm,0 mm
DIRECTION 1,0
DENSITY 8
CLS
BITMAP 0,0,40,240,0,<9600 raw bytes>
PRINT 1,N
```
- 40 mm × 8 dots/mm = 320 dots = **40 bytes per row**; 30 mm = **240 rows** → 9,600 bytes per label image. `width` is in **bytes**, `height` in **dots** ([TSPL manual p. 67](https://fs.tscprinters.com/system/files/31-0000001-00_tspl_tspl2_programming_3_0.pdf); [HackerNoon](https://www.hackernoon.com/how-to-print-images-with-tspl-and-javascript)).
- Commands are ASCII lines ending in CR LF. The bitmap bytes are **raw binary** right after the last comma, not hex, followed by CR LF (UNVERIFIED for Xprinter firmware; bench test).
- Copies: send the bitmap **once** and use `PRINT 1,N`. 20 copies then take about 20 × 32 mm ÷ 127 mm/s ≈ 5 s of printing. 20 *different* labels = 192 KB; at an assumed 10–20 KB/s SPP throughput (**UNVERIFIED**) that is about 10–20 s → within NFR-09.
- FR-52 retry: send one `PRINT 1,1` job per label when labels differ, and count completed jobs so a retry resumes at the next label. When copies are identical, split them into jobs of e.g. 5 so a failure loses at most one job.

### 5.4 Rendering the bitmap (in the app)
- Draw the label on an offscreen canvas at **exactly 320 × 240 px** (1 px = 1 dot). Never scale afterwards: scaling smears barcode bars.
- Persian text: use the bundled Vazirmatn (or the app's Persian font) with canvas text shaping, which handles Arabic-script joining and RTL. Persian digits for price/size; Latin digits under the barcode (decision A6/A7).
- Threshold to 1-bit (luminance < 128 → black), no dithering for text and barcode.
- **Polarity pitfall:** the HackerNoon article states that bit `1` = white (not printed) and `0` = black ([source](https://www.hackernoon.com/how-to-print-images-with-tspl-and-javascript)); the TSC manual does not say it in words. Make the polarity a single constant and confirm it in the bench test.
- **Barcode:** draw bars with **integer dot widths** (narrow module = 2 dots = 0.25 mm at 203 dpi). An internal 12-digit **Code 128 (set C)** code needs about 101 modules + 2 × 10 quiet-zone modules = 121 × 0.25 ≈ 30 mm, which fits the 40 mm width (symbol structure from general Code 128 knowledge, UNVERIFIED). A manufacturer **EAN-13** (95 modules + quiet zones ≈ 113 modules) at 2 dots is ≈ 28 mm, but 0.25 mm is below the usual EAN nominal module, so retail scanners outside the app may struggle (UNVERIFIED). Our camera scanner is the only reader required (HW-03), and NFR-04 is checked on real labels.
- Option: draw the text as a bitmap and the barcode with the printer's native `BARCODE` command for perfectly crisp bars. Syntax: TSPL manual `BARCODE` section, page not checked (UNVERIFIED).

### 5.5 Known pitfalls
1. **Wrong variant bought** (USB-only or USB+LAN XP-365B). Show the owner a photo of "Bluetooth" on the box or label.
2. **Label position on a wide head.** On the 76 mm head of the XP-365B a 40 mm label sits where the media guides put it, so X = 0 may not be the label edge. Expose an X/Y offset (dots) in Settings → Printer and use `SHIFT`/`REFERENCE` (TSPL manual, pages UNVERIFIED).
3. **Gap calibration** after each new roll type, or labels drift and print across the gap. Add a "Calibrate" button (TSPL `GAPDETECT`, UNVERIFIED for Xprinter).
4. **Printer in ESC/POS (receipt) mode.** Some Xprinter "2-in-1" units switch between label and receipt mode with a button sequence (UNVERIFIED). If TSPL commands come out as text, the unit is in receipt mode.
5. **SPP disconnects when the screen turns off** on some phones. Keep the connection inside an active print job and reconnect per job rather than holding the socket open.
6. **Density/heat.** Barcode bars bleed if `DENSITY` is too high. Start at 8 and tune on the bench.
7. **Fallback** FR-53: the same 320 × 240 bitmaps feed the PDF label sheet, so the PDF and the printer always match.

---

## 6. Open items / UNVERIFIED summary
- XP-365B: Bluetooth version and Classic/BLE, core diameter, gap sensor, TSPL `BITMAP` behaviour. Manufacturer page unreachable; specs come from resellers ([Elryan](https://www.elryan.com/en/xprinter-xp365b-label-printer-black-1058916.html), [ATC](https://atcglobal.pk/product/xprinter-xp-365b-bluetooth-thermal-label-printer/)) and a [user manual copy](https://manuals.plus/ae/1005002408817934).
- XP-P323B: TSPL support (one reseller lists it, the made-in-china listing names only ESC/POS), core, Bluetooth type.
- Iranian prices and stock for every model: not obtained (sites unreachable). The owner or orchestrator should check Torob for "XP-365B بلوتوث" and "XP-P323B" before buying.
- Iraq: the XP-365B listed at Elryan is the **non-Bluetooth** variant; a Bluetooth unit in Iraq is UNVERIFIED.
- Label thickness 0.15 mm, gap 2–3 mm, SPP throughput, Android permission names, Code 128/EAN module counts: UNVERIFIED (general knowledge, not fetched).

## Skill gaps noticed
- No skill covers **peripherals** (label/receipt printers, Bluetooth Classic from Capacitor, TSPL/ZPL/ESC-POS raster). `mcu-reference`, `electrical-calcs` and `wokwi-simulation` do not apply to this task. Suggest a `label-printing` skill with the content of section 5.
- `electrical-calcs/calc.py` has no roll-capacity or Bluetooth transfer-time commands. The arithmetic in section 4 was done by hand (and this agent had no shell to run the script in any case).
