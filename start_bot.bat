@echo off
cd /d Z:\bot_discord

:loop
node index.js
echo Bot crashed... restarting in 5 seconds
timeout /t 5
goto loop