#!/usr/bin/env python3
"""Zip a set of files. Usage: zipfiles.py <out.zip> <file1> [name1] [file2] [name2] ...
Args alternate: path, in-zip name. Prints {"ok": true}."""
import json
import sys
import zipfile

def main():
    args = sys.argv[1:]
    if len(args) < 3:
        print(json.dumps({"ok": False, "error": "not enough arguments"}))
        return
    out_zip = args[0]
    rest = args[1:]
    pairs = []
    i = 0
    while i < len(rest):
        path = rest[i]
        name = rest[i + 1] if i + 1 < len(rest) and not rest[i + 1].startswith("/") else None
        pairs.append((path, name))
        i += 2 if name is not None else 1
    try:
        with zipfile.ZipFile(out_zip, "w", zipfile.ZIP_DEFLATED) as z:
            for path, name in pairs:
                z.write(path, name or path.split("/")[-1])
        print(json.dumps({"ok": True, "output": out_zip}))
    except Exception as e:
        print(json.dumps({"ok": False, "error": str(e)}))

if __name__ == "__main__":
    main()
