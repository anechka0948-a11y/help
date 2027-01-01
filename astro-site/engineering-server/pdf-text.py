import io
import json
import sys

from pypdf import PdfReader


def extract_pages(data):
    reader = PdfReader(io.BytesIO(data))
    if reader.is_encrypted:
        raise ValueError("encrypted")
    if len(reader.pages) > 1000:
        raise ValueError("page-limit")
    pages = []
    characters = 0
    for page in reader.pages:
        text = page.extract_text().strip()
        characters += len(text)
        if characters > 8_000_000:
            raise ValueError("text-limit")
        pages.append(text)
    return pages


if __name__ == "__main__":
    try:
        payload = {"pages": extract_pages(sys.stdin.buffer.read())}
    except ValueError as error:
        payload = {"error": str(error) if str(error) in {"encrypted", "page-limit", "text-limit"} else "invalid"}
    except Exception:
        payload = {"error": "invalid"}
    sys.stdout.buffer.write(json.dumps(payload, ensure_ascii=False).encode("utf-8"))
