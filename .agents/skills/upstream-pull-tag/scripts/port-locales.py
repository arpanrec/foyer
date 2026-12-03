#!/usr/bin/env python3
"""Apply upstream's translation changes between two upstream refs to foyer's non-English locales.

For every public/locales/<lang>/common.json except English, each key whose value changed between
<base-ref> and <upstream-ref> (added, edited or removed upstream) is set to upstream's new value or
removed, in upstream's key order. Keys upstream did not touch keep foyer's value, so foyer's own keys
(and any foyer edits to untouched keys) survive. A key foyer changed away from both upstream values
is reported as a conflict and still takes upstream's value. English is never written: foyer edits it
by hand.

Usage: port-locales.py <base-ref> <upstream-ref> [--apply]
Without --apply it only prints, per locale, how many keys changed upstream and how many it would
write. Run `pnpm exec oxfmt public/locales` after --apply.
"""

import json
import os
import subprocess
import sys

LOCALES = "public/locales"


def show(ref, path):
    result = subprocess.run(["git", "show", f"{ref}:{path}"], capture_output=True, text=True, check=False)
    return json.loads(result.stdout) if result.returncode == 0 else None


def flatten(tree, prefix=()):
    out = {}
    for key, value in tree.items():
        if isinstance(value, dict):
            out.update(flatten(value, prefix + (key,)))
        else:
            out[prefix + (key,)] = value
    return out


def set_path(tree, path, value):
    for key in path[:-1]:
        tree = tree.setdefault(key, {})
    tree[path[-1]] = value


def delete_path(tree, path):
    for key in path[:-1]:
        tree = tree.get(key)
        if not isinstance(tree, dict):
            return
    tree.pop(path[-1], None)


def main():
    args = [a for a in sys.argv[1:] if a != "--apply"]
    if len(args) != 2:
        sys.exit(__doc__)
    base_ref, upstream_ref = args
    apply = "--apply" in sys.argv

    total = 0
    conflicts = []
    for lang in sorted(os.listdir(LOCALES)):
        if lang == "en":
            continue
        path = f"{LOCALES}/{lang}/common.json"
        upstream = show(upstream_ref, path)
        if upstream is None:
            continue
        before = flatten(show(base_ref, path) or {})
        after = flatten(upstream)
        with open(path, encoding="utf-8") as handle:
            current = json.load(handle)
        flat_current = flatten(current)

        # upstream's order, so new keys land where upstream put them; removed keys last
        order = list(after) + [p for p in before if p not in after]
        changed = [p for p in order if before.get(p) != after.get(p)]
        written = 0
        for key in changed:
            if key in flat_current and key in before and flat_current[key] not in (before[key], after.get(key)):
                conflicts.append((lang, ".".join(key), before[key], flat_current[key], after.get(key)))
            if key in after:
                if flat_current.get(key) != after[key]:
                    set_path(current, key, after[key])
                    written += 1
            elif key in flat_current:
                delete_path(current, key)
                written += 1
        total += written
        if apply and written:
            with open(path, "w", encoding="utf-8") as handle:
                handle.write(json.dumps(current, ensure_ascii=False, indent=4) + "\n")
        print(f"{lang}\tchanged upstream: {len(changed)}\twritten: {written}")

    print(f"total written: {total}")
    print(f"conflicts: {len(conflicts)}")
    for lang, key, was, foyer, now in conflicts:
        print(f"  {lang} {key}: base={was!r} foyer={foyer!r} upstream={now!r}")


if __name__ == "__main__":
    main()
