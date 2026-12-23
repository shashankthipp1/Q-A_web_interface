"""Small in-memory document index with lexical retrieval."""
import io
import math
import re
from collections import Counter
from pathlib import Path

STOP = set("a an and are as at be by for from in is it of on or that the this to was what when where which who with".split())


def tokens(text):
    return [word for word in re.findall(r"[\w]+", text.lower()) if word not in STOP and len(word) > 1]


def extract(data, filename):
    extension = Path(filename).suffix.lower()
    if extension in {".txt", ".md"}:
        return [data.decode("utf-8-sig", errors="replace")]
    if extension == ".pdf":
        from pypdf import PdfReader
        return [page.extract_text() or "" for page in PdfReader(io.BytesIO(data)).pages]
    if extension == ".docx":
        from docx import Document
        doc = Document(io.BytesIO(data))
        paragraphs = [p.text for p in doc.paragraphs]
        paragraphs.extend(" | ".join(cell.text for cell in row.cells) for table in doc.tables for row in table.rows)
        return ["\n".join(paragraphs)]
    raise ValueError("Supported formats are TXT, MD, PDF and DOCX.")


def chunk_pages(pages, size=180, overlap=35):
    chunks = []
    for page, text in enumerate(pages, 1):
        words = text.split()
        for start in range(0, len(words), size - overlap):
            part = words[start:start + size]
            if part:
                chunks.append({"page": page, "text": " ".join(part)})
            if start + size >= len(words):
                break
    return chunks


def retrieve(question, chunks, limit=4):
    """Rank chunks using BM25 with corpus document frequencies."""
    query = set(tokens(question))
    if not query or not chunks:
        return []
    counts = [Counter(tokens(c["text"])) for c in chunks]
    lengths = [sum(c.values()) for c in counts]
    average = sum(lengths) / len(lengths) or 1
    frequencies = {term: sum(term in c for c in counts) for term in query}
    ranked = []
    for chunk, count, length in zip(chunks, counts, lengths):
        score = 0.0
        for term in query:
            frequency = count[term]
            if frequency:
                inverse = math.log(1 + (len(counts) - frequencies[term] + 0.5) / (frequencies[term] + 0.5))
                score += inverse * frequency * 2.5 / (frequency + 1.5 * (0.25 + 0.75 * length / average))
        if score > 0:
            ranked.append({**chunk, "score": score})
    return sorted(ranked, key=lambda item: item["score"], reverse=True)[:limit]


def extractive_answer(question, passages):
    if not passages:
        return "I couldn't find a relevant passage in the uploaded documents."
    query = set(tokens(question))
    candidates = []
    for index, passage in enumerate(passages, 1):
        for sentence in re.split(r"(?<=[.!?])\s+", passage["text"]):
            overlap = len(query.intersection(tokens(sentence)))
            if overlap:
                candidates.append((overlap, passage["score"], index, sentence))
    candidates.sort(key=lambda item: (item[0], item[1]), reverse=True)
    selected, seen = [], set()
    for _, _, index, sentence in candidates:
        if sentence not in seen:
            selected.append(f"{sentence} [{index}]")
            seen.add(sentence)
        if len(selected) == 3:
            break
    return "\n\n".join(selected) or "I couldn't find a relevant passage in the uploaded documents."
