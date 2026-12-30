#!/usr/bin/env python3
"""Build the two imposed A4 PDFs and verify every spread. AI: Codex.

Version 1.1.0, 30/12/2026 11:17 AEDT. AI: Claude Opus 5.6, high effort: the accommodation
front cover QR opens the Stay list, and PDFs carry the version.
"""
import tempfile
from pathlib import Path

import pypdfium2 as pdfium
import zxingcpp
from pypdf import PdfReader, PdfWriter
from weasyprint import HTML

HERE = Path(__file__).resolve().parent
MM = 72 / 25.4
URLS = {
    "stay": "https://lovemallacoota.au/accom.html",
    "directory": "https://lovemallacoota.au/directory.html",
    "add": "https://lovemallacoota.au/add-listing.html",
    "claim": "https://lovemallacoota.au/claim.html",
    "girl": "https://girl.oze.au/",
    "care": "https://domains.oze.au/websites.html",
}
JOBS = {
    # Each pair is in physical left-to-right order: [back, front], [2, 3].
    "general": [["claim", "directory"], ["add", "care"]],
    "accommodation": [["care", "stay"], ["add", "girl"]],
}


def make_qrs():
    assets = HERE / "assets"
    assets.mkdir(exist_ok=True)
    for key, url in URLS.items():
        barcode = zxingcpp.create_barcode(url, zxingcpp.BarcodeFormat.QRCode)
        svg = zxingcpp.write_barcode_to_svg(barcode, add_quiet_zones=True)
        (assets / f"qr-{key}.svg").write_text(svg, encoding="utf-8")


def build(name):
    dest = HERE / f"love-mallacoota-{name}-A4.pdf"
    with tempfile.TemporaryDirectory() as tmp:
        raw = Path(tmp) / "raw.pdf"
        HTML(filename=str(HERE / f"{name}.html")).write_pdf(raw)
        writer = PdfWriter(clone_from=PdfReader(raw))
        writer.add_metadata({"/Author": "Colin Dixon", "/Title": f"Love Mallacoota: {name}"})
        writer.write(dest)
    return dest


def check(path, expected_qrs):
    doc = pdfium.PdfDocument(path)
    reader = PdfReader(path)
    assert len(doc) == 2, f"{path.name}: expected two spreads, got {len(doc)}"
    previews = HERE / "previews"
    previews.mkdir(exist_ok=True)
    for i, page in enumerate(doc):
        w, h = page.get_size()
        assert abs(w / MM - 297) < 0.5 and abs(h / MM - 210) < 0.5, (w, h)
        image = page.render(scale=150 / 72).to_pil().convert("RGB")
        found = sorted(b.text for b in zxingcpp.read_barcodes(image))
        expected = sorted(URLS[k] for k in expected_qrs[i])
        assert found == expected, (path.name, i, found, expected)
        # A phone should only see one code on each folded A5 panel.
        for j, key in enumerate(expected_qrs[i]):
            half = image.crop((j * image.width // 2, 0, (j + 1) * image.width // 2, image.height))
            decoded = [b.text for b in zxingcpp.read_barcodes(half)]
            assert decoded == [URLS[key]], (path.name, i, j, decoded, key)
        tp = page.get_textpage()
        boxes = [tp.get_charbox(k) for k in range(tp.count_chars())
                 if tp.get_text_range(k, 1).strip()]
        assert boxes, "Empty page"
        edge = min(min(b[0] for b in boxes), min(b[1] for b in boxes),
                   w - max(b[2] for b in boxes), h - max(b[3] for b in boxes)) / MM
        fold = min(min(abs(b[0] - w / 2), abs(b[2] - w / 2))
                   if not b[0] <= w / 2 <= b[2] else 0 for b in boxes) / MM
        assert edge >= 6.0 and fold >= 9.0, (path.name, i, edge, fold)
        for font in (reader.pages[i]["/Resources"].get("/Font") or {}).values():
            f = font.get_object()
            if "/DescendantFonts" in f:
                f = f["/DescendantFonts"][0].get_object()
            assert f.get("/Subtype") == "/Type3" or any(
                k in (f.get("/FontDescriptor") or {})
                for k in ("/FontFile", "/FontFile2", "/FontFile3")
            ), f"Font not embedded: {f.get('/BaseFont')}"
        preview = previews / f"{path.stem}-{'outside' if i == 0 else 'inside'}.png"
        image.quantize(256).save(preview, optimize=True)
        print(f"{path.name} spread {i+1}: {w/MM:.1f} x {h/MM:.1f} mm; "
              f"edge {edge:.1f} mm, fold {fold:.1f} mm; QR {found or 'none'}")
    # Check expected headings on each imposed spread.
    for i, expected in enumerate(("Colin Dixon", "Three ways to be listed")):
        assert expected in reader.pages[i].extract_text(), (path.name, i, expected)


if __name__ == "__main__":
    make_qrs()
    for name, qrs in JOBS.items():
        check(build(name), qrs)
    print("All booklet checks passed.")
