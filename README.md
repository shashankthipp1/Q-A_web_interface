# Document Desk

A responsive document Q&A workspace connected to FastAPI. Upload TXT, Markdown, text-based PDF or DOCX files, ask questions, and expand citations to inspect retrieved passages.

## Run

Use Python 3.10 or later.

```sh
python -m venv .venv
```

Activate the environment with `.venv\Scripts\Activate.ps1` on Windows or `source .venv/bin/activate` on macOS/Linux. Then run

```sh
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

Open http://127.0.0.1:8000. Upload `sample.txt` and ask “When does the Alder project launch?”

## Answer modes

By default, BM25 retrieval selects relevant passages and the app returns an extractive, cited answer. For generated answers, run Ollama locally with a downloaded model and set `OLLAMA_MODEL` to its name before starting Uvicorn. For example, in PowerShell use `$env:OLLAMA_MODEL = "llama3.2"`. The app calls Ollama on port 11434.

## Storage and scope

Documents and their index live in server memory and are cleared on restart. This single-workspace demo shares its library across clients. Scanned PDFs require OCR before upload. The upload limit is 10 MB per file. API documentation is available at /docs.

## Verification

Run `python -m unittest discover -s tests` from the project directory. The retrieval tests cover chunking, citations and empty results. The upload, question, source expansion and removal flow was also checked in Chrome. The optional Ollama integration requires a running local model and was not exercised in these checks.
