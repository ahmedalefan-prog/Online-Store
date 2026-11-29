#!/usr/bin/env python3
"""Electrical calculators for hardware design. Standard library only."""
import argparse
import json
import math
import sys

E24 = [10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30,
       33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91]
E24_VALUES = sorted(v * 10 ** d for d in range(0, 7) for v in E24)  # 10 ohm .. 9.1 Mohm


def fmt_ohm(r):
    if r >= 1e6:
        return f"{r / 1e6:g} Mohm"
    if r >= 1e3:
        return f"{r / 1e3:g} kohm"
    return f"{r:g} ohm"


def e24_at_or_above(r):
    for v in E24_VALUES:
        if v >= r - 1e-9:
            return v
    return E24_VALUES[-1]


def emit(args, data, lines):
    if args.json:
        print(json.dumps(data, indent=2))
    else:
        print("\n".join(lines))


# ---------------------------------------------------------------- power
def cmd_power(args):
    with open(args.file, encoding="utf-8") as f:
        spec = json.load(f)
    cycle = float(spec["cycle_s"])
    rows, errors = [], []
    total_avg = total_peak = 0.0
    for comp in spec["components"]:
        states = comp["states"]
        t = sum(float(s["s"]) for s in states)
        if not math.isclose(t, cycle, rel_tol=1e-6, abs_tol=1e-6):
            errors.append(f"{comp['name']}: states sum to {t:g} s, cycle is {cycle:g} s")
            continue
        avg = sum(float(s["ma"]) * float(s["s"]) for s in states) / cycle
        peak = max(float(s["ma"]) for s in states)
        total_avg += avg
        total_peak += peak
        rows.append({"name": comp["name"], "avg_ma": avg, "peak_ma": peak,
                     "source": comp.get("source", "MISSING SOURCE")})
    if errors:
        print("ERROR:\n  " + "\n  ".join(errors), file=sys.stderr)
        sys.exit(2)

    data = {"cycle_s": cycle, "components": rows,
            "total_avg_ma": total_avg, "total_peak_ma": total_peak}
    lines = [f"Cycle: {cycle:g} s", ""]
    for r in rows:
        flag = "  <-- no datasheet source" if r["source"] == "MISSING SOURCE" else ""
        lines.append(f"  {r['name']:<28} avg {r['avg_ma']:10.4f} mA   peak {r['peak_ma']:9.3f} mA{flag}")
    lines += ["", f"Average current : {total_avg:.4f} mA",
              f"Worst-case peak : {total_peak:.3f} mA (all peaks coinciding)"]

    ok = True
    if args.battery_mah:
        usable = args.battery_mah * args.derate
        hours = usable / total_avg if total_avg > 0 else float("inf")
        data.update({"battery_mah": args.battery_mah, "derate": args.derate,
                     "battery_hours": hours, "battery_days": hours / 24})
        lines.append(f"Battery life    : {hours:.1f} h = {hours / 24:.1f} days "
                     f"({args.battery_mah:g} mAh x {args.derate:g} derate)")
    if args.reg_ma:
        headroom = (args.reg_ma - total_peak) / args.reg_ma
        passed = headroom >= 0.30
        ok = ok and passed
        data.update({"regulator_ma": args.reg_ma, "headroom": headroom, "headroom_ok": passed})
        lines.append(f"Regulator       : {args.reg_ma:g} mA rated, headroom {headroom * 100:.1f}% "
                     f"-> {'PASS' if passed else 'FAIL (need >= 30%)'}")
    emit(args, data, lines)
    if not ok:
        sys.exit(1)


# ---------------------------------------------------------------- divider
def divider_eval(vin, r1, r2):
    vout = vin * r2 / (r1 + r2)
    i_ua = vin / (r1 + r2) * 1e6
    zout = r1 * r2 / (r1 + r2)
    return vout, i_ua, zout


def cmd_divider(args):
    if args.r1 and args.r2:
        vout, i_ua, zout = divider_eval(args.vin, args.r1, args.r2)
        data = {"vin": args.vin, "r1": args.r1, "r2": args.r2, "vout": vout,
                "current_ua": i_ua, "source_impedance_ohm": zout}
        lines = [f"R1 {fmt_ohm(args.r1)} (top), R2 {fmt_ohm(args.r2)} (bottom)",
                 f"Vout at Vin={args.vin:g} V : {vout:.4f} V",
                 f"Divider current      : {i_ua:.1f} uA",
                 f"Source impedance     : {fmt_ohm(round(zout))}"]
        emit(args, data, lines)
        return

    if not args.vout or args.vout >= args.vin:
        print("ERROR: give --vout lower than --vin, or both --r1 and --r2", file=sys.stderr)
        sys.exit(2)
    cands = []
    for r2 in E24_VALUES:
        r1 = e24_at_or_above(r2 * (args.vin / args.vout - 1))  # larger R1 -> Vout stays <= target
        total = r1 + r2
        if not 10e3 <= total <= 220e3:
            continue
        vout, i_ua, zout = divider_eval(args.vin, r1, r2)
        if vout > args.vout:
            continue
        cands.append({"r1": r1, "r2": r2, "vout": vout, "error_pct": (args.vout - vout) / args.vout * 100,
                      "current_ua": i_ua, "source_impedance_ohm": zout})
    cands.sort(key=lambda c: (c["error_pct"], c["r1"] + c["r2"]))
    best = cands[:5]
    lines = [f"Vin max {args.vin:g} V -> target Vout <= {args.vout:g} V (E24, total 10k-220k)"]
    for c in best:
        lines.append(f"  R1 {fmt_ohm(c['r1']):>10}  R2 {fmt_ohm(c['r2']):>10}  Vout {c['vout']:.3f} V "
                     f"({c['error_pct']:.2f}% under)  I {c['current_ua']:.1f} uA")
    emit(args, {"candidates": best}, lines)


# ---------------------------------------------------------------- pull-up
I2C_MODES = {  # UM10204 table 10: rise time max (ns), IOL (mA) at VOL 0.4 V
    "standard": (1000, 3.0),
    "fast": (300, 3.0),
    "fastplus": (120, 20.0),
}


def cmd_pullup(args):
    tr_ns, iol_ma = I2C_MODES[args.mode]
    vol = 0.4
    rp_min = (args.vcc - vol) / (iol_ma / 1000)
    rp_max = (tr_ns * 1e-9) / (0.8473 * args.cbus_pf * 1e-12)
    ok = rp_min <= rp_max
    data = {"mode": args.mode, "rp_min_ohm": rp_min, "rp_max_ohm": rp_max, "feasible": ok}
    lines = [f"I2C {args.mode} mode, Vcc {args.vcc:g} V, Cbus {args.cbus_pf:g} pF",
             f"Rp min : {fmt_ohm(round(rp_min))}  (sink limit {iol_ma:g} mA at 0.4 V)",
             f"Rp max : {fmt_ohm(round(rp_max))}  (rise time {tr_ns} ns)"]
    if ok:
        pick = next((v for v in E24_VALUES if rp_min <= v <= rp_max and v >= 2000), None)
        if pick is None:
            pick = next((v for v in E24_VALUES if rp_min <= v <= rp_max), None)
        data["suggested_ohm"] = pick
        lines.append(f"Suggest: {fmt_ohm(pick)} (count pull-ups already on breakout boards: they add in parallel)")
    else:
        lines.append("NOT FEASIBLE: reduce bus capacitance (shorter wires, fewer devices) or lower the speed")
    emit(args, data, lines)
    if not ok:
        sys.exit(1)


# ---------------------------------------------------------------- LED
def cmd_led(args):
    if args.vf >= args.vs:
        print("ERROR: forward voltage must be below supply", file=sys.stderr)
        sys.exit(2)
    r = (args.vs - args.vf) / (args.if_ma / 1000)
    pick = e24_at_or_above(r)
    i_real = (args.vs - args.vf) / pick * 1000
    p_mw = i_real ** 2 * pick / 1000
    data = {"r_exact_ohm": r, "r_e24_ohm": pick, "current_ma": i_real, "resistor_power_mw": p_mw}
    lines = [f"Exact {r:.1f} ohm -> use {fmt_ohm(pick)} (E24, next above)",
             f"Actual current {i_real:.2f} mA, resistor dissipation {p_mw:.2f} mW"]
    emit(args, data, lines)


# ---------------------------------------------------------------- I2C check
def cmd_i2c_check(args):
    seen, problems = {}, []
    for item in args.bus.split(","):
        item = item.strip()
        if not item:
            continue
        name, _, addr_s = item.partition("=")
        addr = int(addr_s, 0)
        if addr < 0x08 or addr > 0x77:
            problems.append(f"{name.strip()} at 0x{addr:02X} is a reserved address")
        seen.setdefault(addr, []).append(name.strip())
    for addr, names in sorted(seen.items()):
        if len(names) > 1:
            problems.append(f"0x{addr:02X} used by {', '.join(names)}")
    data = {"addresses": {f"0x{a:02X}": n for a, n in sorted(seen.items())}, "problems": problems}
    lines = [f"  0x{a:02X}  {', '.join(n)}" for a, n in sorted(seen.items())]
    lines.append("CONFLICTS:\n  " + "\n  ".join(problems) if problems else "No conflicts.")
    emit(args, data, lines)
    if problems:
        sys.exit(1)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--json", action="store_true", help="machine-readable output")
    sub = p.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("power")
    s.add_argument("--file", required=True)
    s.add_argument("--battery-mah", type=float)
    s.add_argument("--derate", type=float, default=0.8)
    s.add_argument("--reg-ma", type=float)
    s.set_defaults(func=cmd_power)

    s = sub.add_parser("divider")
    s.add_argument("--vin", type=float, required=True)
    s.add_argument("--vout", type=float)
    s.add_argument("--r1", type=float)
    s.add_argument("--r2", type=float)
    s.set_defaults(func=cmd_divider)

    s = sub.add_parser("pullup")
    s.add_argument("--vcc", type=float, required=True)
    s.add_argument("--cbus-pf", type=float, required=True)
    s.add_argument("--mode", choices=list(I2C_MODES), default="standard")
    s.set_defaults(func=cmd_pullup)

    s = sub.add_parser("led")
    s.add_argument("--vs", type=float, required=True)
    s.add_argument("--vf", type=float, required=True)
    s.add_argument("--if-ma", type=float, required=True)
    s.set_defaults(func=cmd_led)

    s = sub.add_parser("i2c-check")
    s.add_argument("--bus", required=True)
    s.set_defaults(func=cmd_i2c_check)

    # allow --json anywhere on the command line
    argv = sys.argv[1:]
    as_json = "--json" in argv
    argv = [a for a in argv if a != "--json"]
    args = p.parse_args(argv)
    args.json = as_json
    args.func(args)


if __name__ == "__main__":
    main()
