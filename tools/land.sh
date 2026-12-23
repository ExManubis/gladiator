#!/bin/sh
# Merges a pull request when its check is green: tools/land.sh <number>
# Waits up to five minutes for a check that is still running. Refuses a red one, and one that was pushed to in the meantime.
set -e; R=repos/ExManubis/gladiator; N=${1:?which pull request?}
SHA=$(gh api $R/pulls/$N --jq .head.sha); i=0
while :; do
  S=$(gh api "$R/commits/$SHA/check-runs?check_name=check" --jq '.check_runs[0] | if . == null then "none" elif .status == "completed" then .conclusion else "running" end')
  case $S in
    success) break ;;
    none|running) i=$((i + 1)); [ $i -lt 26 ] || { echo "check: $S after five minutes. If there is none, the branch may be in conflict with main: git merge origin/main"; exit 1; }; sleep 12 ;;
    *) echo "check: $S. Not merged."; exit 1 ;;
  esac
done
gh api -X PUT $R/pulls/$N/merge -f merge_method=squash -f sha="$SHA" --jq .message
