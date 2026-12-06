@echo off
REM PredictArena: fetch football fixtures and NBA games, save results, store predictions,
REM then export them for the website (web/data/feed.json).
REM Run by Windows Task Scheduler twice a day. Output goes to logs\fixtures.log.
cd /d "%~dp0.."
".venv\Scripts\python.exe" -m src.data.fixtures >> logs\scheduler_output.txt 2>&1
".venv\Scripts\python.exe" -m src.data.nba >> logs\scheduler_output.txt 2>&1
".venv\Scripts\python.exe" -m scripts.export_web_feed >> logs\scheduler_output.txt 2>&1
