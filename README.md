# ContextGPT

Company context chat platform with a React frontend, FastAPI backend, Supabase database, and vLLM-compatible chat completion calls.

## What Is Implemented

- Email/password login against the app `users` table.
- Personal chat sessions and persisted messages.
- Company context file upload to Supabase Storage, extraction, process/load/unload/delete, and usage counts.
- Session-level context file tick/untick.
- Streaming chat from FastAPI to the frontend, with FastAPI calling your vLLM OpenAI-compatible `/v1/chat/completions` endpoint.
- Basic live monitoring cards for active sessions, loaded context tokens, and vLLM reachability.

## Supabase Steps

1. Create a Supabase project.
2. Open Supabase SQL Editor and run `backend/supabase/schema.sql`.
3. Create a private Storage bucket named `company-files` in Storage -> New bucket.
   The backend also tries to create this bucket automatically with the service-role key, but creating it once in the dashboard makes setup obvious.
4. Copy your Project URL, anon key, and service-role key from Project Settings -> API.
5. Create `backend/.env` from `backend/.env.example` and fill:

```bash
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
SUPABASE_STORAGE_BUCKET=company-files
JWT_SECRET=use-a-long-random-string
FRONTEND_ORIGIN=http://localhost:5173
VLLM_BASE_URL=http://localhost:8000/v1
VLLM_API_KEY=EMPTY
VLLM_MODEL=Qwen2.5-7B-Instruct
```

6. Create the demo login after installing backend dependencies:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
PYTHONPATH=. python scripts/create_demo_user.py
```

Demo credentials:

```text
user@company.com
demo
```

## Run Backend

From `backend/`:

```bash
source .venv/bin/activate
uvicorn app.main:app --reload --host 0.0.0.0 --port 8001
```

The backend expects vLLM to be reachable at `VLLM_BASE_URL`. If your vLLM server is on another port or machine, only change that env value. The backend sends OpenAI-compatible chat-completion requests to:

```text
{VLLM_BASE_URL}/chat/completions
```

## Run Frontend

From `project/`:

```bash
npm install
cp .env.example .env
npm run dev
```

Frontend env:

```bash
VITE_API_BASE_URL=http://localhost:8001/api
```

Open `http://localhost:5173`.

## File Storage Notes

Uploaded files are stored in the private Supabase Storage bucket configured by `SUPABASE_STORAGE_BUCKET`.
The `company_files.file_path` column stores the Storage object path, for example:

```text
uploads/3b5f...-LeavePolicy.pdf
defaults/HR_Leave_Policy.md
```

The backend still stores `extracted_text` in Postgres because vLLM needs plain text context for chat requests.

If you manually upload files in the Supabase Storage dashboard, refresh the Files page. The backend automatically creates missing `company_files` metadata rows for Storage objects it finds. Those files start as `Pending`; use the Files page to process and load them before selecting them in chat.
