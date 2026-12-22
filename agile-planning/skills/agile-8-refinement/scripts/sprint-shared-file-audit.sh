#!/usr/bin/env bash
# sprint-shared-file-audit.sh — detect shared-file collisions across sprint stories
#
# Bundled with agile-8-refinement skill. Offline only: it makes no network calls
# and reads no credentials. The caller fetches each Story (Atlassian MCP) and
# writes its summary + description to <text-dir>/<KEY>.txt.
#
# Usage:
#   sprint-shared-file-audit.sh --text-dir <dir> ABC-28 ABC-30 ABC-39 ...
#   sprint-shared-file-audit.sh --fixture path/to/fixture.tsv ABC-28 ABC-30 ...
#
# Exit codes: 0=clean, 1=collisions/watchlist-hits, 2=arg/env error

set -euo pipefail

usage() {
  cat <<EOF
Usage: $(basename "$0") [OPTIONS] [STORY_KEY ...]

Detect shared-file ownership collisions across sprint stories.

Options:
  -w, --watchlist <path>   Optional: per-repo watchlist of always-shared files.
                           Any single story touching one of these triggers a
                           "watchlist hit" row. Omit to skip the section.
  -t, --text-dir <dir>     Directory holding <KEY>.txt per story (summary + description)
  -f, --fixture <path>     Offline fixture TSV (STORY<TAB>file1<TAB>file2 ...)
  -v, --verbose            Print raw extracted text per story
  -h, --help               Show this help

Examples:
  # Story text written by the skill
  $(basename "$0") --text-dir ./story-text ABC-28 ABC-30 ABC-39

  # Pre-extracted fixture
  $(basename "$0") --fixture ./my-sprint-fixture.tsv ABC-28 ABC-30 ABC-39 ABC-40 ABC-41

  # With per-repo watchlist
  $(basename "$0") -w ./scripts/lib/shared-file-watchlist.txt ABC-28 ABC-30

Watchlist file format (one path per line, # for comments):
  CLAUDE.md
  docker-compose.yml
  backend/scheduler/main.py
EOF
}

# ---------- arg parsing ----------
WATCHLIST_PATH=""
TEXT_DIR=""
FIXTURE_PATH=""
VERBOSE=0
STORY_IDS=()

while [[ $# -gt 0 ]]; do
  case "$1" in
    -h|--help)    usage; exit 0 ;;
    -v|--verbose) VERBOSE=1; shift ;;
    -w|--watchlist)
      [[ $# -lt 2 ]] && { echo "ERROR: --watchlist requires a path" >&2; exit 2; }
      WATCHLIST_PATH="$2"; shift 2 ;;
    -t|--text-dir)
      [[ $# -lt 2 ]] && { echo "ERROR: --text-dir requires a path" >&2; exit 2; }
      TEXT_DIR="$2"; shift 2 ;;
    -f|--fixture)
      [[ $# -lt 2 ]] && { echo "ERROR: --fixture requires a path" >&2; exit 2; }
      FIXTURE_PATH="$2"; shift 2 ;;
    -*)
      echo "ERROR: unknown option '$1'" >&2; exit 2 ;;
    *)
      STORY_IDS+=("$1"); shift ;;
  esac
done

# ---------- validate watchlist (optional) ----------
if [[ -n "${WATCHLIST_PATH}" && ! -f "${WATCHLIST_PATH}" ]]; then
  echo "ERROR: watchlist not found: ${WATCHLIST_PATH}" >&2
  exit 2
fi

if [[ ${#STORY_IDS[@]} -eq 0 ]]; then
  echo "ERROR: no story keys provided. Pass story keys as arguments" >&2
  usage >&2
  exit 2
fi

# ---------- load watchlist (if provided) ----------
declare -A WATCHLIST
if [[ -n "${WATCHLIST_PATH}" ]]; then
  while IFS= read -r line; do
    [[ -z "${line}" || "${line}" == \#* ]] && continue
    WATCHLIST["${line}"]=1
  done < "${WATCHLIST_PATH}"
fi

# ---------- file-path extraction regex ----------
# Matches any path with a directory and a known extension, whatever the top-level folder, and root config
# files standing alone (backend/package.json is not also the root package.json).
# Override via env FILE_REGEX / ROOT_FILES_REGEX if your project layout differs.
FILE_REGEX="${FILE_REGEX:-[A-Za-z0-9_.@-]+(/[][A-Za-z0-9_.*@()-]+)+\.(py|pyi|ts|tsx|js|jsx|mjs|cjs|vue|svelte|css|scss|html|go|rs|java|kt|rb|php|cs|swift|c|h|cpp|yml|yaml|md|mdx|sh|toml|json|sql|tf|proto|graphql)}"
ROOT_FILES_REGEX="${ROOT_FILES_REGEX:-(docker-compose[A-Za-z0-9._-]*\.(yml|yaml)|CLAUDE\.md|AGENTS\.md|README\.md|pyproject\.toml|package\.json|go\.mod|Cargo\.toml|\.env\.example)}"

extract_paths_from_text() {
  local text="$1"
  {
    # a URL is not a path in the repo
    echo "${text}" | sed -E 's#[a-z]+://[^[:space:]]+# #g' | grep -oE "${FILE_REGEX}" || true
    echo "${text}" | grep -oE "(^|[^A-Za-z0-9_./-])${ROOT_FILES_REGEX}" | grep -oE "${ROOT_FILES_REGEX}\$" || true
  } | sed -E 's/[,;:"]//g; s/'"'"'//g; s#^\./##' | sort -u
}

# ---------- build story→files map ----------
declare -A STORY_FILES  # key → space-separated file list

if [[ -n "${FIXTURE_PATH}" ]]; then
  # Offline fixture mode: TSV with STORY<TAB>file1<TAB>file2...
  if [[ ! -f "${FIXTURE_PATH}" ]]; then
    echo "ERROR: fixture not found: ${FIXTURE_PATH}" >&2
    exit 2
  fi
  declare -A FIXTURE_MAP
  while IFS=$'\t' read -r story_id rest; do
    [[ -z "${story_id}" || "${story_id}" == \#* ]] && continue
    FIXTURE_MAP["${story_id}"]="${rest}"
  done < "${FIXTURE_PATH}"

  for story in "${STORY_IDS[@]}"; do
    if [[ -n "${FIXTURE_MAP[${story}]:-}" ]]; then
      files=$(echo "${FIXTURE_MAP[${story}]}" | tr '\t' '\n' | sort -u | tr '\n' ' ')
      STORY_FILES["${story}"]="${files}"
    else
      STORY_FILES["${story}"]=""
    fi
    if [[ ${VERBOSE} -eq 1 ]]; then
      echo "[VERBOSE] ${story} (fixture): ${STORY_FILES[${story}]}"
    fi
  done
else
  # Text mode: <TEXT_DIR>/<KEY>.txt per story
  if [[ -z "${TEXT_DIR}" || ! -d "${TEXT_DIR}" ]]; then
    echo "ERROR: --text-dir <dir> or --fixture <path> required" >&2
    exit 2
  fi
  for story in "${STORY_IDS[@]}"; do
    text=""
    [[ -f "${TEXT_DIR}/${story}.txt" ]] && text=$(cat "${TEXT_DIR}/${story}.txt")
    if [[ ${VERBOSE} -eq 1 ]]; then
      echo "[VERBOSE] ${story} raw text: ${text}" >&2
    fi
    files=$(extract_paths_from_text "${text}" | tr '\n' ' ')
    STORY_FILES["${story}"]="${files}"
  done
fi

# ---------- build file→stories collision map ----------
declare -A FILE_STORIES

for story in "${STORY_IDS[@]}"; do
  files_str="${STORY_FILES[${story}]:-}"
  [[ -z "${files_str}" ]] && continue
  for f in ${files_str}; do
    [[ -z "${f}" ]] && continue
    if [[ -n "${FILE_STORIES[${f}]:-}" ]]; then
      if [[ " ${FILE_STORIES[${f}]} " != *" ${story} "* ]]; then
        FILE_STORIES["${f}"]="${FILE_STORIES[${f}]} ${story}"
      fi
    else
      FILE_STORIES["${f}"]="${story}"
    fi
  done
done

for wf in "${!WATCHLIST[@]}"; do
  if [[ -z "${FILE_STORIES[${wf}]:-}" ]]; then
    FILE_STORIES["${wf}"]=""
  fi
done

# ---------- output ----------
COLLISION_FOUND=0
WATCHLIST_HIT=0

declare -a COLLISION_ROWS=()
declare -a WATCHLIST_ROWS=()

for f in $(echo "${!FILE_STORIES[@]}" | tr ' ' '\n' | sort); do
  stories="${FILE_STORIES[${f}]:-}"
  story_count=$(echo "${stories}" | tr ' ' '\n' | grep -c '\S' || true)
  is_watchlist=0
  for wf in "${!WATCHLIST[@]}"; do
    if [[ "${f}" == ${wf} || "${f}" == "${wf}" ]]; then
      is_watchlist=1
      break
    fi
  done

  if [[ "${story_count}" -ge 2 ]]; then
    COLLISION_FOUND=1
    COLLISION_ROWS+=("${story_count}	${f}	${stories}")
  fi

  if [[ "${is_watchlist}" -eq 1 && "${story_count}" -ge 1 ]]; then
    WATCHLIST_HIT=1
    WATCHLIST_ROWS+=("${story_count}	${f}	${stories}")
  fi
done

align_table() {
  awk -F'\t' '
    { rows[NR]=$0; for(i=1;i<=NF;i++) if(length($i)>w[i]) w[i]=length($i) }
    END { for(r=1;r<=NR;r++) {
      n=split(rows[r],f,"\t")
      for(i=1;i<=n;i++) printf "%-*s  ", w[i], f[i]
      printf "\n"
    }}
  '
}

print_section() {
  local title="$1"; shift
  local -n rows_ref=$1
  [[ ${#rows_ref[@]} -eq 0 ]] && return
  echo
  echo "=== ${title} ==="
  echo
  {
    printf '%s\t%s\t%s\n' "COUNT" "FILE" "STORIES"
    printf '%s\t%s\t%s\n' "-----" "----" "-------"
    for row in "${rows_ref[@]}"; do
      printf '%s\n' "${row}"
    done
  } | align_table
  echo
  echo "Total: ${#rows_ref[@]} row(s)"
}

echo
echo "Sprint Shared-File Audit"
echo "Stories: ${STORY_IDS[*]}"
echo "Watchlist: ${WATCHLIST_PATH:-<none>}"
echo "Date: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo

if [[ ${COLLISION_FOUND} -eq 0 && ${WATCHLIST_HIT} -eq 0 ]]; then
  echo "No collisions or watchlist hits detected."
  exit 0
fi

declare -a SORTED_COLLISION=()
if [[ ${#COLLISION_ROWS[@]} -gt 0 ]]; then
  mapfile -t SORTED_COLLISION < <(printf '%s\n' "${COLLISION_ROWS[@]}" | sort -t$'\t' -k1 -rn)
fi

declare -a SORTED_WATCHLIST=()
if [[ ${#WATCHLIST_ROWS[@]} -gt 0 ]]; then
  mapfile -t SORTED_WATCHLIST < <(printf '%s\n' "${WATCHLIST_ROWS[@]}" | sort -t$'\t' -k1 -rn)
fi

print_section "COLLISIONS (file touched by ≥2 stories)" SORTED_COLLISION
print_section "WATCHLIST HITS (always-shared files touched)" SORTED_WATCHLIST

echo
echo "Action: For each collision, add 'blocks'/'is blocked by' Jira links."
echo "        Earlier story (smaller key) blocks later story unless sprint order differs."
echo

exit 1
