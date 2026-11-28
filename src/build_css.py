"""בונה את site/style.css: מוריד את הגופן Heebo (גרסה קבועה, רישיון OFL), בודק שלא שונה, ומטמיע אותו בקובץ העיצוב."""
import base64, hashlib, pathlib, subprocess, tarfile, tempfile

VERSION = "5.3.0"
FILES = {
    "__HEBREW__": ("heebo-hebrew-wght-normal.woff2", "f1f7cfaef59431c7b391df81fb05520273303840bbe917213a2ab9f41b839675"),
    "__LATIN__":  ("heebo-latin-wght-normal.woff2",  "50dae2e12dae22c920388023e35aaebcd1e1d27bbe915c83d64210377e083e60"),
}
root = pathlib.Path(__file__).resolve().parent.parent
css = (root / "src" / "style.src.css").read_text(encoding="utf-8")

with tempfile.TemporaryDirectory() as tmp:
    subprocess.run(["npm", "pack", f"@fontsource-variable/heebo@{VERSION}", "--silent"], cwd=tmp, check=True, stdout=subprocess.DEVNULL)
    tgz = next(pathlib.Path(tmp).glob("*.tgz"))
    with tarfile.open(tgz) as t:
        for token, (name, sha) in FILES.items():
            data = t.extractfile(f"package/files/{name}").read()
            if hashlib.sha256(data).hexdigest() != sha:
                raise SystemExit(f"קובץ הגופן {name} שונה מהצפוי – עוצר")
            css = css.replace(token, base64.b64encode(data).decode())

(root / "site" / "style.css").write_text(css, encoding="utf-8")
print("style.css נבנה")
