from __future__ import annotations

import csv
import json
from io import StringIO
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as ET


def detect_file_type(filename: str) -> str:
    suffix = Path(filename).suffix.lower().lstrip(".")
    if suffix in {"pdf", "docx", "txt", "md", "json", "csv"}:
        return suffix
    return "code"


def extract_text(path: Path, file_type: str) -> str:
    if file_type in {"txt", "md", "code"}:
        return path.read_text(encoding="utf-8", errors="ignore")
    if file_type == "json":
        data = json.loads(path.read_text(encoding="utf-8", errors="ignore"))
        return json.dumps(data, indent=2, ensure_ascii=False)
    if file_type == "csv":
        raw = path.read_text(encoding="utf-8", errors="ignore")
        reader = csv.reader(StringIO(raw))
        return "\n".join(" | ".join(row) for row in reader)
    if file_type == "docx":
        return _extract_docx(path)
    if file_type == "pdf":
        try:
            from pypdf import PdfReader  # type: ignore
        except Exception:
            return "PDF text extraction requires installing pypdf. The file is stored and can still be tracked."
        reader = PdfReader(str(path))
        return "\n".join(page.extract_text() or "" for page in reader.pages)
    return path.read_text(encoding="utf-8", errors="ignore")


def _extract_docx(path: Path) -> str:
    with ZipFile(path) as archive:
        xml = archive.read("word/document.xml")
    root = ET.fromstring(xml)
    ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
    paragraphs: list[str] = []
    for paragraph in root.iter(f"{{{ns}}}p"):
        parts: list[str] = []
        for node in paragraph.iter():
            if node.tag == f"{{{ns}}}t":
                parts.append(node.text or "")
            elif node.tag == f"{{{ns}}}br":
                parts.append("\n")
        text = "".join(parts).strip()
        if text:
            paragraphs.append(text)
    return "\n\n".join(paragraphs)

