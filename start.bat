@echo off
start "Backend" cmd /k "cd /d d:\printflow-ai\backend && venv\Scripts\activate && uvicorn app.main:app --host 0.0.0.0 --port 8000"
timeout /t 3 /nobreak
start "Frontend" cmd /k "cd /d d:\printflow-ai\frontend && serve -s dist -l 5173"
timeout /t 2 /nobreak
start "Agent" cmd /k "cd /d d:\printflow-ai\backend && venv\Scripts\activate && python agent.py"
