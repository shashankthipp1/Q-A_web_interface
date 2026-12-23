import json
import os
import uuid
from pathlib import Path
from threading import Lock
from urllib.error import URLError
from urllib.request import Request, urlopen

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .retrieval import chunk_pages, extract, extractive_answer, retrieve

app = FastAPI(title="Document Desk API", version="1.0.0")
documents = {}
lock = Lock()
MAX_BYTES = 10 * 1024 * 1024
SUPPORTED = {".txt", ".md", ".pdf", ".docx"}


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    documents: list["IndexedDocument"] | None = None


class Passage(BaseModel):
    page: int = Field(ge=1)
    text: str = Field(max_length=10000)


class IndexedDocument(BaseModel):
    id: str = Field(max_length=100)
    name: str = Field(max_length=255)
    passages: list[Passage] = Field(max_length=1000)


Question.model_rebuild()


def stateless():
    return bool(os.getenv("VERCEL"))


@app.get("/api/config")
def config():
    return {"stateless": stateless()}


@app.get("/api/documents")
def list_documents():
    with lock:
        return [{"id": key, "name": value["name"], "chunks": len(value["chunks"])} for key, value in documents.items()]


@app.post("/api/documents", status_code=201)
async def upload_document(file: UploadFile = File(...)):
    name = Path(file.filename or "document").name
    if Path(name).suffix.lower() not in SUPPORTED:
        raise HTTPException(400, "Use a TXT, MD, PDF or DOCX file.")
    limit = 2 * 1024 * 1024 if stateless() else MAX_BYTES
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(413, "File exceeds the upload limit.")
    try:
        chunks = chunk_pages(extract(data, name))
    except Exception as exc:
        raise HTTPException(400, "The document could not be read.") from exc
    if not chunks:
        raise HTTPException(400, "No text was found in the document.")
    key = str(uuid.uuid4())
    if stateless():
        if sum(len(c["text"]) for c in chunks) > 400000 or any(len(c["text"]) > 10000 for c in chunks):
            raise HTTPException(413, "Document text exceeds the hosted preview limit.")
        return {"id": key, "name": name, "chunks": len(chunks), "passages": chunks}
    with lock:
        documents[key] = {"name": name, "chunks": chunks}
    return {"id": key, "name": name, "chunks": len(chunks)}


@app.delete("/api/documents/{document_id}", status_code=204)
def delete_document(document_id: str):
    with lock:
        if document_id not in documents:
            raise HTTPException(404, "Document not found.")
        del documents[document_id]


def generate_answer(question, passages):
    model = os.getenv("OLLAMA_MODEL", "").strip()
    if not model or not passages:
        return extractive_answer(question, passages), "extractive"
    context = "\n\n".join(f"[{i}] {p['name']}, page {p['page']}: {p['text']}" for i, p in enumerate(passages, 1))
    prompt = ("Answer the question using only the supplied document excerpts. "
              "Cite excerpts with [1], [2], etc. If the excerpts do not answer the question, say so.\n\n"
              f"Excerpts:\n{context}\n\nQuestion: {question}")
    payload = json.dumps({"model": model, "prompt": prompt, "stream": False}).encode()
    request = Request("http://127.0.0.1:11434/api/generate", data=payload, headers={"Content-Type": "application/json"})
    try:
        with urlopen(request, timeout=90) as response:
            return json.load(response)["response"].strip(), "ollama"
    except (URLError, TimeoutError, KeyError, ValueError) as exc:
        raise HTTPException(503, "The local model is unavailable. Check Ollama and OLLAMA_MODEL.") from exc


@app.post("/api/ask")
def ask(body: Question):
    question = body.question.strip()
    if not question:
        raise HTTPException(400, "Enter a question.")
    if stateless():
        supplied = body.documents or []
        if len(supplied) > 20 or sum(len(p.text) for d in supplied for p in d.passages) > 800000:
            raise HTTPException(413, "Workspace exceeds the hosted text limit.")
        chunks = [{**p.model_dump(), "name": d.name, "document_id": d.id}
                  for d in supplied for p in d.passages]
        if not chunks:
            raise HTTPException(400, "Upload a document first.")
    else:
        with lock:
            if not documents:
                raise HTTPException(400, "Upload a document first.")
            chunks = [{**chunk, "name": doc["name"], "document_id": key}
                      for key, doc in documents.items() for chunk in doc["chunks"]]
    passages = retrieve(question, chunks)
    answer, mode = generate_answer(question, passages)
    return {"answer": answer, "mode": mode, "sources": [
        {"number": i, "name": p["name"], "page": p["page"], "text": p["text"], "document_id": p["document_id"]}
        for i, p in enumerate(passages, 1)]}


app.mount("/", StaticFiles(directory="web", html=True), name="web")
