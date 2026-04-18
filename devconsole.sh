#!/usr/bin/env bash
# ╔══════════════════════════════════════════════════════════════════════════════╗
# ║  Lee Assistant — Dev Console                                                ║
# ║  A tmux-based service launcher for the Lee-Assistant monorepo.              ║
# ║                                                                             ║
# ║  Usage:  ./devconsole.sh                                                    ║
# ║  Keys:   Prefix (Ctrl-b) then select window, or press ESC in any pane      ║
# ║          to open the interactive switcher.                                  ║
# ╚══════════════════════════════════════════════════════════════════════════════╝
set -euo pipefail

# ─── Configuration ────────────────────────────────────────────────────────────

SESSION_NAME="lee-dev"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# ─── Service Registry ────────────────────────────────────────────────────────
# Format:  "name|directory|command|description"
#
# To add a new service, just append a line here. The console will pick it up
# automatically in the selection menu, the switcher, and the kill/restart UI.
# ──────────────────────────────────────────────────────────────────────────────

SERVICES=(
  "backend-v1|lee-backend|pnpm start dev|NestJS Backend (v1)"
  "extension|lee-extension|pnpm dev|Chrome Extension (Plasmo)"
  "backend-v2|lee-backend-v2|uv run uvicorn lee_backend_v2.main:app --port 8001 --reload|Python Backend (v2)"
  # ── Future services — uncomment when ready ──
  # "admin-backend|lee-admin-backend|pnpm start dev|Admin Backend"
  # "admin-front|lee-admin-front|pnpm dev|Admin Frontend"
)

# ─── Colors & Helpers ─────────────────────────────────────────────────────────

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
MAGENTA='\033[0;35m'
BOLD='\033[1m'
DIM='\033[2m'
INVERT='\033[7m'
RESET='\033[0m'

_field() { echo "$1" | cut -d'|' -f"$2"; }

print_header() {
  clear
  echo -e "${MAGENTA}${BOLD}"
  echo "  ╔═══════════════════════════════════════════╗"
  echo "  ║       🚀  Lee Dev Console  🚀             ║"
  echo "  ╚═══════════════════════════════════════════╝"
  echo -e "${RESET}"
}

# Read a single keypress, handling arrow key escape sequences
read_key() {
  local key
  IFS= read -rsn1 key
  # Handle escape sequences (arrow keys)
  if [[ "$key" == $'\x1b' ]]; then
    local seq
    IFS= read -rsn1 -t 0.1 seq
    if [[ "$seq" == "[" ]]; then
      IFS= read -rsn1 -t 0.1 seq
      case "$seq" in
        A) echo "UP" ;;
        B) echo "DOWN" ;;
        *) echo "ESC" ;;
      esac
    else
      echo "ESC"
    fi
  elif [[ "$key" == "" ]]; then
    echo "ENTER"
  elif [[ "$key" == " " ]]; then
    echo "SPACE"
  else
    echo "$key"
  fi
}

# ─── Check Dependencies ──────────────────────────────────────────────────────

for dep in tmux pnpm; do
  if ! command -v "$dep" &>/dev/null; then
    echo -e "${RED}Error: '$dep' is not installed.${RESET}" >&2
    exit 1
  fi
done

# ─── Service Selection Menu ──────────────────────────────────────────────────

select_services() {
  local -a selected=()
  local cursor=0
  local total=${#SERVICES[@]}

  # Initialize all as selected by default
  for i in "${!SERVICES[@]}"; do
    selected+=("1")
  done

  while true; do
    print_header
    echo -e "  ${BOLD}Select services to launch:${RESET}"
    echo -e "  ${DIM}  ↑↓ navigate  ${BOLD}Space${DIM} toggle  ${BOLD}a${DIM} all  ${BOLD}n${DIM} none  ${BOLD}Enter${DIM} confirm${RESET}"
    echo

    for i in "${!SERVICES[@]}"; do
      local entry="${SERVICES[$i]}"
      local name=$(_field "$entry" 1)
      local desc=$(_field "$entry" 4)

      local pointer="  "
      local line_style=""
      if [[ $i -eq $cursor ]]; then
        pointer="${CYAN}▸${RESET} "
        line_style="${BOLD}"
      fi

      if [[ "${selected[$i]}" == "1" ]]; then
        printf "  ${pointer}${GREEN}[✔]${RESET}  ${line_style}%-16s${RESET}  ${DIM}%s${RESET}\n" "$name" "$desc"
      else
        printf "  ${pointer}${DIM}[ ]${RESET}  ${line_style}%-16s${RESET}  ${DIM}%s${RESET}\n" "$name" "$desc"
      fi
    done

    echo

    local key
    key=$(read_key)

    case "$key" in
      UP)
        [[ $cursor -gt 0 ]] && cursor=$((cursor - 1))
        ;;
      DOWN)
        [[ $cursor -lt $((total - 1)) ]] && cursor=$((cursor + 1))
        ;;
      SPACE)
        [[ "${selected[$cursor]}" == "1" ]] && selected[$cursor]="0" || selected[$cursor]="1"
        ;;
      a|A)
        for i in "${!SERVICES[@]}"; do selected[$i]="1"; done
        ;;
      n|N)
        for i in "${!SERVICES[@]}"; do selected[$i]="0"; done
        ;;
      ENTER)
        # Confirm — collect selected indices
        SELECTED_INDICES=()
        for i in "${!SERVICES[@]}"; do
          [[ "${selected[$i]}" == "1" ]] && SELECTED_INDICES+=("$i")
        done
        if [[ ${#SELECTED_INDICES[@]} -eq 0 ]]; then
          echo -e "  ${RED}No services selected. Pick at least one.${RESET}"
          sleep 1
          continue
        fi
        return 0
        ;;
    esac
  done
}

# ─── Build the Switcher Script ───────────────────────────────────────────────
# This script is injected into a special "console" window.  It lets the user
# switch to any service window, or kill / restart individual services.

create_switcher_script() {
  local script_path="/tmp/lee-dev-switcher.sh"
  cat > "$script_path" << 'SWITCHER_EOF'
#!/usr/bin/env bash
SESSION="lee-dev"
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
CYAN='\033[0;36m'; MAGENTA='\033[0;35m'; BOLD='\033[1m'
DIM='\033[2m'; RESET='\033[0m'

read_key() {
  local key
  IFS= read -rsn1 key
  if [[ "$key" == $'\x1b' ]]; then
    local seq
    IFS= read -rsn1 -t 0.1 seq
    if [[ "$seq" == "[" ]]; then
      IFS= read -rsn1 -t 0.1 seq
      case "$seq" in
        A) echo "UP" ;;
        B) echo "DOWN" ;;
        *) echo "ESC" ;;
      esac
    else
      echo "ESC"
    fi
  elif [[ "$key" == "" ]]; then
    echo "ENTER"
  elif [[ "$key" == " " ]]; then
    echo "SPACE"
  else
    echo "$key"
  fi
}

get_windows() {
  tmux list-windows -t "$SESSION" -F "#{window_index}|#{window_name}|#{pane_pid}" 2>/dev/null
}

cursor=0
status_msg=""

while true; do
  clear
  echo -e "${MAGENTA}${BOLD}"
  echo "  ╔═══════════════════════════════════════════╗"
  echo "  ║       ⚡  Service Switcher  ⚡             ║"
  echo "  ╚═══════════════════════════════════════════╝"
  echo -e "${RESET}"
  echo -e "  ${DIM}  ↑↓ navigate  ${BOLD}Enter${DIM} switch  ${BOLD}k${DIM} kill  ${BOLD}K${DIM} kill all  ${BOLD}E${DIM} exit all  ${BOLD}r${DIM} restart${RESET}"
  echo -e "  ${DIM}  ${BOLD}m${DIM} monitor all    ${BOLD}q${DIM} stay    ${BOLD}Esc${DIM} (from any window) return${RESET}"
  echo

  mapfile -t windows < <(get_windows)
  win_tmux_idxs=()
  win_names=()
  win_statuses=()
  total=0

  for w in "${windows[@]}"; do
    IFS='|' read -r widx wname wpid <<< "$w"

    # Skip the console window
    if [[ "$wname" == "console" ]]; then
      continue
    fi

    win_tmux_idxs+=("$widx")
    win_names+=("$wname")

    child_count=$(pgrep -P "$wpid" 2>/dev/null | wc -l | tr -d ' ')
    if [[ "$child_count" -gt 0 ]]; then
      win_statuses+=("running")
    else
      win_statuses+=("stopped")
    fi
    total=$((total + 1))
  done

  # Clamp cursor
  [[ $cursor -ge $total ]] && cursor=$((total - 1))
  [[ $cursor -lt 0 ]] && cursor=0

  for i in $(seq 0 $((total - 1))); do
    local_name="${win_names[$i]}"
    local_status="${win_statuses[$i]}"

    pointer="   "
    line_start=""
    line_end=""
    if [[ $i -eq $cursor ]]; then
      pointer=" ${CYAN}▸${RESET} "
      line_start="${BOLD}"
      line_end="${RESET}"
    fi

    if [[ "$local_status" == "running" ]]; then
      printf "${pointer}${GREEN}●${RESET}  ${line_start}%-16s${line_end}  ${DIM}running${RESET}\n" "$local_name"
    else
      printf "${pointer}${RED}○${RESET}  ${line_start}%-16s${line_end}  ${DIM}stopped${RESET}\n" "$local_name"
    fi
  done

  # Show status message if any
  if [[ -n "$status_msg" ]]; then
    echo
    echo -e "  $status_msg"
    status_msg=""
  fi

  if [[ $total -eq 0 ]]; then
    echo -e "  ${DIM}No services running.${RESET}"
    read_key > /dev/null
    continue
  fi

  key=$(read_key)

  case "$key" in
    UP)
      [[ $cursor -gt 0 ]] && cursor=$((cursor - 1))
      ;;
    DOWN)
      [[ $cursor -lt $((total - 1)) ]] && cursor=$((cursor + 1))
      ;;
    ENTER)
      tmux select-window -t "${SESSION}:${win_tmux_idxs[$cursor]}"
      exit 0
      ;;
    k)
      target_name="${win_names[$cursor]}"
      target_tidx="${win_tmux_idxs[$cursor]}"
      tmux send-keys -t "${SESSION}:${target_tidx}" C-c 2>/dev/null
      sleep 1
      tmux send-keys -t "${SESSION}:${target_tidx}" C-c 2>/dev/null
      sleep 0.5
      status_msg="${GREEN}✔ Killed ${target_name}${RESET}"
      ;;
    K)
      for tidx in "${win_tmux_idxs[@]}"; do
        tmux send-keys -t "${SESSION}:${tidx}" C-c 2>/dev/null
        sleep 0.1
        tmux send-keys -t "${SESSION}:${tidx}" C-c 2>/dev/null
      done
      status_msg="${GREEN}✔ Killed all services${RESET}"
      ;;
    e|E)
      for tidx in "${win_tmux_idxs[@]}"; do
        tmux send-keys -t "${SESSION}:${tidx}" C-c 2>/dev/null
        sleep 0.1
        tmux send-keys -t "${SESSION}:${tidx}" C-c 2>/dev/null
      done
      tmux kill-session -t "$SESSION" 2>/dev/null
      exit 0
      ;;
    r|R)
      target_name="${win_names[$cursor]}"
      target_tidx="${win_tmux_idxs[$cursor]}"
      tmux send-keys -t "${SESSION}:${target_tidx}" C-c 2>/dev/null
      sleep 1
      tmux send-keys -t "${SESSION}:${target_tidx}" C-c 2>/dev/null
      sleep 1
      tmux send-keys -t "${SESSION}:${target_tidx}" Up Enter 2>/dev/null
      status_msg="${GREEN}✔ Restarted ${target_name}${RESET}"
      ;;
    m|M)
      bash /tmp/lee-dev-monitor.sh 2>/dev/null
      ;;
    q|Q|ESC) exit 0 ;;
  esac
done
SWITCHER_EOF
  chmod +x "$script_path"
  echo "$script_path"
}

# ─── Monitor Mode Script ─────────────────────────────────────────────────────
# Creates a script that builds a tiled view of all service panes.

create_monitor_script() {
  local script_path="/tmp/lee-dev-monitor.sh"
  cat > "$script_path" << 'MONITOR_EOF'
#!/usr/bin/env bash
SESSION="lee-dev"
MONITOR_WIN="monitor"

# If monitor window already exists, just switch to it
if tmux list-windows -t "$SESSION" -F "#{window_name}" 2>/dev/null | grep -q "^${MONITOR_WIN}$"; then
  tmux select-window -t "${SESSION}:${MONITOR_WIN}"
  exit 0
fi

# Collect service windows (skip console and monitor)
svc_indices=()
svc_names=()
svc_dirs=()
svc_cmds=()

while IFS='|' read -r widx wname; do
  [[ "$wname" == "console" || "$wname" == "$MONITOR_WIN" ]] && continue
  svc_indices+=("$widx")
  svc_names+=("$wname")
done < <(tmux list-windows -t "$SESSION" -F "#{window_index}|#{window_name}" 2>/dev/null)

total=${#svc_indices[@]}
[[ $total -eq 0 ]] && exit 0

# Create the monitor window with the first service's output
first_dir=$(tmux display-message -t "${SESSION}:${svc_indices[0]}" -p "#{pane_current_path}" 2>/dev/null)
tmux new-window -t "$SESSION" -n "$MONITOR_WIN" -c "${first_dir:-/tmp}"

# Set pane border format to show service name
tmux set-option -t "${SESSION}:${MONITOR_WIN}" pane-border-format " #{pane_title} " 2>/dev/null
tmux set-option -t "${SESSION}:${MONITOR_WIN}" pane-border-status top 2>/dev/null
tmux set-option -t "${SESSION}:${MONITOR_WIN}" pane-border-style "fg=#444444" 2>/dev/null
tmux set-option -t "${SESSION}:${MONITOR_WIN}" pane-active-border-style "fg=#ff6b6b" 2>/dev/null

# First pane: pipe from first service
tmux send-keys -t "${SESSION}:${MONITOR_WIN}" "printf '\\033]2;${svc_names[0]}\\033\\\\' && tmux pipe-pane -t '${SESSION}:${svc_indices[0]}' -o 'cat' ; tail -f /dev/null" C-c
tmux send-keys -t "${SESSION}:${MONITOR_WIN}" "printf '\\033]2;${svc_names[0]}\\033\\\\' && clear && echo '═══ ${svc_names[0]} ═══' && tmux capture-pane -t '${SESSION}:${svc_indices[0]}' -p -S -50" Enter

# For ≤3 services: stack vertically
# For 4+: use tiled layout (2x2 grid etc.)
if [[ $total -le 3 ]]; then
  # Create remaining panes with vertical splits
  for ((i=1; i<total; i++)); do
    tmux split-window -t "${SESSION}:${MONITOR_WIN}" -v -c "${first_dir:-/tmp}"
    tmux send-keys -t "${SESSION}:${MONITOR_WIN}" "printf '\\033]2;${svc_names[$i]}\\033\\\\' && clear && echo '═══ ${svc_names[$i]} ═══' && tmux capture-pane -t '${SESSION}:${svc_indices[$i]}' -p -S -50" Enter
  done
  tmux select-layout -t "${SESSION}:${MONITOR_WIN}" even-vertical
else
  # Create remaining panes and use tiled layout
  for ((i=1; i<total; i++)); do
    tmux split-window -t "${SESSION}:${MONITOR_WIN}" -v -c "${first_dir:-/tmp}"
    tmux send-keys -t "${SESSION}:${MONITOR_WIN}" "printf '\\033]2;${svc_names[$i]}\\033\\\\' && clear && echo '═══ ${svc_names[$i]} ═══' && tmux capture-pane -t '${SESSION}:${svc_indices[$i]}' -p -S -50" Enter
  done
  tmux select-layout -t "${SESSION}:${MONITOR_WIN}" tiled
fi

# Set up a refresh loop in each pane — captures output from the real service pane
for ((i=0; i<total; i++)); do
  local_pane="${SESSION}:${MONITOR_WIN}.${i}"
  tmux send-keys -t "$local_pane" C-c 2>/dev/null
  tmux send-keys -t "$local_pane" "printf '\\033]2;${svc_names[$i]}\\033\\\\' && while true; do clear; echo -e '\\033[1;35m═══ ${svc_names[$i]} ═══\\033[0m'; tmux capture-pane -t '${SESSION}:${svc_indices[$i]}' -p -S -40 2>/dev/null; sleep 2; done" Enter
done

# Select first pane
tmux select-pane -t "${SESSION}:${MONITOR_WIN}.0"
tmux select-window -t "${SESSION}:${MONITOR_WIN}"
MONITOR_EOF
  chmod +x "$script_path"
  echo "$script_path"
}

# ─── Key Bindings ─────────────────────────────────────────────────────────────
# ESC        → back to console/switcher
# Shift+M    → toggle monitor (tiled) view
# Alt+arrows → navigate between panes in monitor view
# Alt+1/2/3  → jump to pane by number

setup_keybindings() {
  local monitor_script
  monitor_script=$(create_monitor_script)

  # ESC → switch to popup menu at the bottom
  tmux bind-key -n Escape display-popup -y 100% -h 15 -w 100% -E "bash '${monitor_script%monitor.sh}switcher.sh'"

  # C-Left / C-Right -> Instant Window Navigation
  tmux bind-key -n C-Left previous-window
  tmux bind-key -n C-Right next-window

  # Shift+M → launch or switch to monitor view
  tmux bind-key -n M-m run-shell "bash '${monitor_script}'"
  tmux bind-key -n M run-shell "bash '${monitor_script}'"

  # Alt + Arrow keys → navigate panes (works in monitor view & any multi-pane window)
  tmux bind-key -n M-Up    select-pane -U
  tmux bind-key -n M-Down  select-pane -D
  tmux bind-key -n M-Left  select-pane -L
  tmux bind-key -n M-Right select-pane -R

  # Alt + number → jump to specific pane
  tmux bind-key -n M-1 select-pane -t 0
  tmux bind-key -n M-2 select-pane -t 1
  tmux bind-key -n M-3 select-pane -t 2
  tmux bind-key -n M-4 select-pane -t 3
  tmux bind-key -n M-5 select-pane -t 4
}

# ─── Main ─────────────────────────────────────────────────────────────────────

main() {
  # If session already exists, manage attachment
  if tmux has-session -t "$SESSION_NAME" 2>/dev/null; then
    if [[ -n "${TMUX:-}" ]]; then
      local current_session
      current_session=$(tmux display-message -p '#S' 2>/dev/null || echo "")
      if [[ "$current_session" == "$SESSION_NAME" ]]; then
        echo -e "${RED}Error: You are already inside the running devconsole session.${RESET}"
        echo -e "${YELLOW}Press 'ESC' in any pane to open the switcher, or switch windows manually.${RESET}"
        return 1
      fi
      echo -e "${YELLOW}Session '${SESSION_NAME}' already exists. Switching client...${RESET}"
      tmux switch-client -t "$SESSION_NAME"
    else
      echo -e "${YELLOW}Session '${SESSION_NAME}' already exists. Attaching...${RESET}"
      tmux attach-session -t "$SESSION_NAME"
    fi
    return 0
  fi

  # Show selection menu
  select_services

  # Build the switcher script for the popup
  create_switcher_script > /dev/null

  # Launch selected services directly
  local first=true
  for si in "${SELECTED_INDICES[@]}"; do
    local entry="${SERVICES[$si]}"
    local name=$(_field "$entry" 1)
    local dir=$(_field "$entry" 2)
    local cmd=$(_field "$entry" 3)
    local full_dir="${ROOT_DIR}/${dir}"

    if $first; then
      tmux new-session -d -s "$SESSION_NAME" -n "$name" -c "$full_dir"
      tmux send-keys -t "${SESSION_NAME}:${name}" "$cmd" Enter
      first=false
    else
      tmux new-window -t "$SESSION_NAME" -n "$name" -c "$full_dir"
      tmux send-keys -t "${SESSION_NAME}:${name}" "$cmd" Enter
    fi
  done

  # Set up keybindings
  setup_keybindings

  # (Removed console window auto-select since popup is used instead)

  # Set tmux status bar style
  tmux set-option -t "$SESSION_NAME" status-style "bg=#1a1a2e,fg=#e0e0e0"
  tmux set-option -t "$SESSION_NAME" status-left "#[fg=#ff6b6b,bold] 🚀 LEE #[default] "
  tmux set-option -t "$SESSION_NAME" status-left-length 20
  tmux set-option -t "$SESSION_NAME" status-right "#[fg=#4ecdc4] %H:%M #[default]"
  tmux set-option -t "$SESSION_NAME" window-status-format " #[fg=#888]#I:#W "
  tmux set-option -t "$SESSION_NAME" window-status-current-format " #[fg=#ff6b6b,bold]#I:#W "
  tmux set-option -t "$SESSION_NAME" status-position bottom

  # Attach to session
  tmux attach-session -t "$SESSION_NAME"
}

main "$@"
