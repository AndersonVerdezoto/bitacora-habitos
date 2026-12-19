#!/bin/bash
DIR="$HOME/Escritorio/HabitTracker"
PORT=8765

if ! ss -tuln | grep -q ":$PORT "; then
    cd "$DIR/src" && python3 -m http.server $PORT > /dev/null 2>&1 &
    sleep 0.5
fi

flatpak run com.brave.Browser \
  --app="http://localhost:$PORT" \
  --class="HabitTracker" \
  --window-size=1160,720 \
  --user-data-dir="$HOME/.var/app/com.brave.Browser/data/habit-tracker-profile" &
