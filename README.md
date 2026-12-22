# NCRP Cyber Patrol Workbench

Offline-first cyber patrolling application for processing NCRP cybercrime complaints with two-stage indicator extraction (Regex + local Ollama `llama3.1`), Playwright evidence capture with SHA-256 hashing, cached domain intelligence, configurable rules-based scoring (30% per-category cap), mandatory human verification, Section 79(3)(b) DOCX/PDF takedown notice generation, scheduled domain monitoring, and a 50-complaint labeled extraction benchmark.

---

## Option A: Run the Interactive Full-Stack Web App (Node.js + SQLite)

```bash
npm install
npm run build
npm run dev
```

Open `http://localhost:3000`.

Run the unit test suite:

```bash
npx --yes tsx --test src/core/engine.test.ts
```

---

## Option B: Run the Standalone Offline Python / FastAPI App

### 1. Install Dependencies

```bash
python3 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
playwright install chromium
```

### 2. Optional: Start Local Ollama (for Stage-2 LLM extraction & classification)

```bash
ollama serve
ollama pull llama3.1
```

### 3. Generate Sample CSV Data

```bash
python3 -m app.sample_data
```

### 4. Start the FastAPI Server

```bash
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000` in your browser. You will see the Cyber Patrol dashboard with tabs for Ingestion, Extraction, Website Evidence, Domain Intelligence, Scoring Rules, Verification, Section 79(3)(b) Notices, and Monitoring.

### 5. Run the 50-Complaint Extraction Evaluation

```bash
python3 tests/test_extraction.py
```

---

## Project Layout

- `main.py` — FastAPI entry point serving HTML/JS templates and REST API routes
- `config.yaml` — Offline mode, SQLite path, Ollama URL/model, Playwright & monitoring settings
- `scoring_rules.yaml` — Editable scoring rules and weights (30% category cap)
- `app/` — Modular Python backend (`database.py`, `ingestion.py`, `extraction.py`, `site_analysis.py`, `domain_intel.py`, `payment_scoring.py`, `classification.py`, `notices.py`, `monitoring.py`, `sample_data.py`)
- `templates/` — Jinja2 HTML UI templates + editable Section 79(3)(b) notice template (`notice_79_3_b.j2`)
- `static/` — Offline CSS and vanilla JS frontend assets for the FastAPI app
- `data/` — SQLite database (`cyberpatrol.db`), sample CSVs, and exported reports
- `evidence/` — Headless browser screenshots & SHA-256 ledger artifacts
- `tests/` — 50 labeled complaint rows (`labeled_complaints.json` & `labeled_complaints_50.csv`) and `test_extraction.py`
- `src/` & `server.ts` — Full-stack interactive React + Express workbench running on port 3000
