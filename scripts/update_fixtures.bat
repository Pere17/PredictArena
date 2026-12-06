@echo off
REM PredictArena: fetch football fixtures and NBA games, save results, store predictions,
REM then export them for the website (web/data/feed.json).
REM Optional now: GitHub Actions runs the same job in the cloud.
REM Run by Windows Task Scheduler twice a day. Output goes to logs\fixtures.log.
cd /d "%~dp0.."
REM The cloud job (.github/workflows/update.yml) shares the database through the private
REM Supabase bucket: take its latest copy first and hand ours back at the end.
".venv\Scripts\python.exe" -m scripts.cloud_sync pull >> logs\scheduler_output.txt 2>&1 || exit /b 1
".venv\Scripts\python.exe" -m src.data.fixtures >> logs\scheduler_output.txt 2>&1
".venv\Scripts\python.exe" -m src.data.nba >> logs\scheduler_output.txt 2>&1
".venv\Scripts\python.exe" -m scripts.export_web_feed >> logs\scheduler_output.txt 2>&1
".venv\Scripts\python.exe" -m scripts.cloud_sync push >> logs\scheduler_output.txt 2>&1
