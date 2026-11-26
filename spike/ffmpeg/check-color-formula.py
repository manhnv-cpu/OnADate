#!/usr/bin/env python3
"""OQ-016 check: lutyuv + hue reproduce Y' = clip(C*(Y-128)+128+255*B, 16, 235), U/V' = clip(128+S*(U-128), 0, 255)
on a real frame (testsrc2 640x360 yuv420p). Prints max abs error per plane. Run: python3 check-color-formula.py"""
import subprocess, sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); FF = os.path.join(HERE, "out/bin/ffmpeg")
W, H = 640, 360

def raw(vf):
    cmd = [FF, "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", f"testsrc2=size={W}x{H}:rate=30",
           "-vf", vf, "-frames:v", "1", "-pix_fmt", "yuv420p", "-f", "rawvideo", "-"]
    return subprocess.run(cmd, check=True, capture_output=True).stdout

def formula_graph(b, c, s):
    # commas inside single quotes so the filtergraph parser keeps them
    y = f"clip((val-128)*{c}+128+{255*b},minval,maxval)"
    return f"format=yuv420p,lutyuv=y='{y}',hue=s={s}"

base = raw("format=yuv420p")
ysz, csz = W * H, (W // 2) * (H // 2)
def planes(buf): return buf[:ysz], buf[ysz:ysz + csz], buf[ysz + csz:ysz + 2 * csz]
clip = lambda v, lo, hi: max(lo, min(hi, v))
worst = 0
for (b, c, s) in [(0, 1, 1), (0.1, 1, 1), (-0.2, 1, 1), (0, 1.5, 1), (0, 0.5, 1), (0, 1, 0), (0, 1, 2), (0, 1, 3), (0.1, 1.3, 1.7), (-0.5, 2.0, 0.3)]:
    out = raw(formula_graph(b, c, s))
    (y0, u0, v0), (y1, u1, v1) = planes(base), planes(out)
    ey = max(abs(y1[i] - clip(round(c * (y0[i] - 128) + 128 + 255 * b), 16, 235)) for i in range(0, ysz, 7))
    eu = max(abs(u1[i] - clip(round(128 + s * (u0[i] - 128)), 0, 255)) for i in range(csz))
    ev = max(abs(v1[i] - clip(round(128 + s * (v0[i] - 128)), 0, 255)) for i in range(csz))
    worst = max(worst, ey, eu, ev)
    print(f"B={b:5} C={c:4} S={s:4} max|err| Y={ey} U={eu} V={ev}")
print("WORST", worst, "(<=1 LSB expected)")
sys.exit(0 if worst <= 2 else 1)
