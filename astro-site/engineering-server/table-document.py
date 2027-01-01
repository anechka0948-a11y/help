import io
import json
import struct
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

from pypdf import PdfReader
from image_ocr import recognize


def read_docx(data):
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        info = archive.getinfo("word/document.xml")
        if info.file_size > 16_000_000:
            raise ValueError("size")
        root = ET.fromstring(archive.read(info))
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    return [
        "\n".join("".join(node.text or "" for node in p.findall(".//w:t", ns))
                  for p in root.findall(".//w:p", ns))
    ]


def read_pdf(data):
    import pypdfium2
    from pypdfium2.raw import FPDFBitmap_BGRx

    reader = PdfReader(io.BytesIO(data))
    if reader.is_encrypted:
        raise ValueError("encrypted")
    if len(reader.pages) > 30:
        raise ValueError("page-limit")
    pages = [page.extract_text(extraction_mode="layout").strip() for page in reader.pages]
    if all(pages):
        return pages
    with pypdfium2.PdfDocument(data) as document:
        for index, text in enumerate(pages):
            if text:
                continue
            page = document[index]
            try:
                scale = min(3, 2400 / max(page.get_size()))
                rendered = page.render(scale=scale, force_bitmap_format=FPDFBitmap_BGRx)
                try:
                    pixels = bytes(rendered.buffer)
                    bitmap_height = -rendered.height
                    if sys.platform != "win32":
                        # Use standard bottom-up BMP rows for the Linux OCR reader.
                        stride = rendered.stride
                        pixels = b"".join(pixels[i:i + stride]
                                          for i in range(len(pixels) - stride, -1, -stride))
                        bitmap_height = rendered.height
                    file_header = struct.pack("<2sIHHI", b"BM", 54 + len(pixels), 0, 0, 54)
                    bitmap_header = struct.pack(
                        "<IiiHHIIiiII", 40, rendered.width, bitmap_height, 1, 32,
                        0, len(pixels), 0, 0, 0, 0,
                    )
                    image = file_header + bitmap_header + pixels
                finally:
                    rendered.close()
            finally:
                page.close()
            if sys.platform == "win32":
                result = subprocess.run(
                    ["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass",
                     "-File", str(Path(__file__).with_name("image-text.ps1"))],
                    input=image, capture_output=True, check=True, timeout=20,
                )
                pages[index] = json.loads(result.stdout)["text"]
            else:
                pages[index] = recognize(image)
    return pages


try:
    data = sys.stdin.buffer.read()
    pages = read_pdf(data) if sys.argv[1] == "pdf" else read_docx(data)
    if sum(map(len, pages)) > 2_000_000:
        raise ValueError("size")
    answer = {"pages": pages}
except ValueError as error:
    answer = {"error": str(error) if str(error) in {"encrypted", "page-limit", "size"} else "invalid"}
except Exception:
    answer = {"error": "reader"}
sys.stdout.buffer.write(json.dumps(answer, ensure_ascii=False).encode("utf-8"))
