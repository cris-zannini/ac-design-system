#!/usr/bin/env python3
"""Confere se build/css/tokens.css (gerado de tokens/*.json) bate com o :root de
colors_and_type.css.

Enquanto o CSS ainda é mantido à mão, este teste garante que os JSON (a fonte
do app) e o CSS (a fonte do site) dizem a mesma coisa. Resolve var() e
color-mix() dos dois lados e compara o valor final de cada --ac-*.

    npm run build:tokens && python3 scripts/check_tokens.py

Sai com código 1 se algum token do CSS faltar ou tiver valor diferente.
Tokens que só existem nos JSON (por exemplo as rampas de gradiente
--ac-level-N-top/bottom) são listados, mas não reprovam.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HAND = ROOT / "colors_and_type.css"
GEN = ROOT / "build" / "css" / "tokens.css"


def read_root(path):
    css = path.read_text()
    start = css.index(":root {")
    block = css[start:css.index("\n}\n", start) + 2]
    block = re.sub(r"/\*.*?\*/", "", block, flags=re.S)
    return {n: " ".join(v.split()) for n, v in re.findall(r"(--ac-[\w-]+):\s*([^;]+);", block)}


def mix(a, b, p):
    a, b = a.lstrip("#"), b.lstrip("#")
    return "#" + "".join(
        f"{round(int(a[i:i+2], 16) * p + int(b[i:i+2], 16) * (1 - p)):02X}" for i in (0, 2, 4)
    )


def resolver(decls):
    cache = {}

    def resolve(name):
        if name in cache:
            return cache[name]
        value = decls[name]
        m = re.fullmatch(
            r"color-mix\(in srgb, var\((--ac-[\w-]+)\) (\d+)%, var\((--ac-[\w-]+)\)\)", value
        )
        if m:
            value = mix(resolve(m.group(1)), resolve(m.group(3)), int(m.group(2)) / 100)
        else:
            value = re.sub(r"var\((--ac-[\w-]+)\)", lambda mm: resolve(mm.group(1)), value)
        value = re.sub(r"#[0-9a-fA-F]{6}\b", lambda mm: mm.group(0).upper(), value)
        value = re.sub(r"(\d)\.0\b", r"\1", value)  # 1.0 → 1
        cache[name] = value
        return value

    return resolve


def main():
    if not GEN.exists():
        print("build/css/tokens.css não existe. Rode: npm run build:tokens")
        return 1
    hand, gen = read_root(HAND), read_root(GEN)
    rh, rg = resolver(hand), resolver(gen)

    missing = [n for n in hand if n not in gen]
    diff = [(n, rh(n), rg(n)) for n in hand if n in gen and rh(n) != rg(n)]
    extra = [n for n in gen if n not in hand]

    for n in missing:
        print(f"FALTA   {n}")
    for n, a, b in diff:
        print(f"DIFERE  {n}\n        CSS:  {a}\n        JSON: {b}")
    if extra:
        print(f"Só nos JSON ({len(extra)}): " + ", ".join(extra))

    ok = not missing and not diff
    print(f"\n{len(hand)} tokens do CSS conferidos: " + ("todos iguais." if ok else f"{len(missing)} faltando, {len(diff)} diferentes."))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
