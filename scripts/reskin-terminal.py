"""Re-theme the SIMBA beta terminal export with the Simba Fund palette.

Usage: python3 scripts/reskin-terminal.py <beta-index.html> public/terminal/index.html
"""
import re
import sys

src, out = sys.argv[1], sys.argv[2]
s = open(src, encoding="utf-8").read()
n0 = len(s)


def sub_once(pattern, repl, text, flags=0):
    new, n = re.subn(pattern, lambda _m: repl, text, count=1, flags=flags)
    if n != 1:
        raise SystemExit(f"pattern not found: {pattern[:80]}")
    return new


LIGHT = """:root {
  /* Simba Fund palette, light mode: clean white ground, soft neutral panels, deep Simba green ink, savanna gold accent. */
  --canvas: #FFFFFF;
  --panel: #F7F8F6;
  --rule: #DCE2DD;
  --rule-soft: #E9EDEA;
  --ink: #13241B;
  --muted: #4E5C54;
  --faint: #84908A;
  --link: #1F5A3D;
  --link-bg: #E8F1EB;
  --accent: #1F3A2C;
  --highlight: #A8701F;
  --navy: #1F3A2C;
  --navy-2: #C8892F;
  --up: #15803D;
  --down: #DC2626;
  --warn-bg: #FBF6EC; --warn-ink: #5A4215; --warn-rule: #EAD9B6;
  --font-ui: "Inter", "Segoe UI", system-ui, -apple-system, sans-serif;
  --font-num: "IBM Plex Mono", ui-monospace, "SFMono-Regular", Menlo, monospace;
  --font-brand: "Fraunces", Georgia, serif;
  color-scheme: light;
}"""

DARK = """:root[data-theme="dark"] {
  /* Simba Fund palette, dark mode: deep Simba green ground, layered green panels, warm white text, gold accent. */
  --canvas: #0D1B14; --panel: #142820; --rule: #24392E; --rule-soft: #1B3027; --ink: #F3F1EA; --muted: #A4B3AA; --faint: #6F8278;
  --link: #DDA94E; --link-bg: #2A2A1B; --accent: #C8892F; --highlight: #E3BC6A; --navy: #091510; --navy-2: #C8892F;
  --up: #3CC774; --down: #EF5350; --warn-bg: #1D2A1D; --warn-ink: #EAD9B6; --warn-rule: #24392E;
  --head-bg: #11231A; --chip-bg: #0F2018; --row-hover: #1C3428; --grp-bg: #132A20;
  color-scheme: dark;
}"""

LIGHT_EXTRA = ":root { --head-bg: #F3F5F2; --chip-bg: #ECEFEB; --row-hover: #F0F4F1; --grp-bg: #EEF2EF; }"

s = sub_once(r":root \{\n  /\* SIMBA institutional palette.*?\n\}", LIGHT, s, re.S)
s = sub_once(r':root\[data-theme="dark"\] \{\n  /\* Dark mode: deep navy.*?\n\}', DARK, s, re.S)
s = sub_once(r":root \{ --head-bg: #F6F8FB;[^}]*\}", LIGHT_EXTRA, s)

s = sub_once(
    r'<link rel="stylesheet" href="https://fonts\.googleapis\.com/css2\?family=IBM\+Plex\+Sans[^"]*">',
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Fraunces:opsz,wght@9..144,500;9..144,600&family=IBM+Plex+Mono:wght@400;500&display=swap">',
    s,
)

s = sub_once(
    r'<img class="logo-light" src="data:image/[^"]+" alt="SIMBA FUND"><img class="logo-dark" src="data:image/[^"]+" alt="SIMBA FUND">',
    '<div class="wordmark" role="img" aria-label="Simba Fund">Simba Fund</div>',
    s,
)
s = sub_once(
    r'<img src="data:image/[^"]+" alt="">\s*<span><b>SIMBA</b><small>Fund · Global Macro</small></span>',
    '<span><b>Simba Fund</b><small>Global Macro Terminal</small></span>',
    s,
)

COLOR_MAP = {
    "#0B1220": "#0D1B14", "#172338": "#142820", "#273449": "#24392E", "#1F2C42": "#1B3027",
    "#3B82F6": "#C8892F", "#2563EB": "#1F5A3D", "#1D4ED8": "#173F2C", "#60A5FA": "#DDA94E",
    "#F6F8FB": "#F7F8F6", "#E9EEF5": "#ECEFEB", "#E9EEF6": "#ECEFEB", "#EEF3FA": "#F0F4F1",
    "#EEF2F7": "#EEF2EF", "#E6EFFD": "#E8F1EB", "#E0F2FE": "#F6EEDD", "#0369A1": "#8A5A14",
    "#CBD5E1": "#C9D3CC", "#94A3B8": "#A4B3AA", "#64748B": "#6F8278", "#F8FAFC": "#F3F1EA",
    "#1C2D4A": "#2A2A1B", "#13233D": "#1D2A1D", "#BFDBFE": "#EAD9B6", "#1E3A5F": "#5A4215",
    "#BFD5F5": "#EAD9B6", "#EEF5FE": "#FBF6EC", "#111A2B": "#11231A", "#0F192B": "#0F2018",
    "#1D2B44": "#1C3428", "#13203A": "#132A20", "#D6DEE8": "#DCE2DD", "#E4EAF1": "#E9EDEA",
}
for old, new in COLOR_MAP.items():
    s = re.sub(re.escape(old) + r"\b", new, s, flags=re.I)
s = (
    s.replace("rgba(59,130,246", "rgba(200,137,47")
    .replace("rgba(11,18,32", "rgba(13,27,20")
    .replace("rgba(248,250,252", "rgba(243,241,234")
)

EXTRA_CSS = """
/* Simba Fund reskin */
.lock-card { border-radius: 10px; }
.lock-card .wordmark { font: 600 40px/1.1 var(--font-brand); color: var(--ink); letter-spacing: -0.01em; margin-top: 6px; }
.brand b { font: 600 19px/1 var(--font-brand) !important; letter-spacing: 0 !important; color: #F3F1EA !important; }
.brand small { color: #C8892F !important; letter-spacing: .18em !important; }
#lock .btn { background: var(--accent); color: var(--canvas); border-color: var(--accent); }
:root[data-theme="dark"] #lock .btn { color: #0D1B14; }
.h-brand .h-title { font-family: var(--font-brand) !important; letter-spacing: 0 !important; }
</style>
"""
s = sub_once(r"</style>\s*\n<div id=\"lock\">", EXTRA_CSS + '\n<div id="lock">', s)

s = s.replace("<title>SIMBA Terminal Beta (Copy)</title>", "<title>Simba Fund — Global Macro Terminal</title>")
s = s.replace('<meta name="claude:viewport-fit-sides" content="cover">\n', "")

open(out, "w", encoding="utf-8").write(s)
print("ok", n0, "->", len(s), "data images left:", len(re.findall(r"data:image/", s)))
