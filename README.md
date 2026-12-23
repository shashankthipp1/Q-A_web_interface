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

## Vercel

Vercel detects the FastAPI app in `app/main.py`. Hosted sessions keep indexed passages in the browser tab and send them with each question, so requests can run on different function instances. The hosted limit is 2 MB per upload and 800,000 characters of indexed text per workspace. Refreshing the tab clears its documents. The default hosted answer mode is extractive.

## Static browser preview

GitHub Pages can serve the files in `web/` as a browser-only preview. It accepts TXT and MD files and keeps them in the current tab's memory. It uses local text matching. Run the FastAPI application for PDF, DOCX, BM25 retrieval and optional Ollama generation. Add `?preview=1` to the local app URL to try the browser preview.
