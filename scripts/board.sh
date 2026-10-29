#!/usr/bin/env bash
# Move an M1 issue on the project board: scripts/board.sh <issue-number> <todo|progress|review|done>
set -euo pipefail
PROJECT_ID=PVT_kwHOACjVNs4BpOeL
FIELD_ID=PVTSSF_lAHOACjVNs4BpOeLzhnrC5I
case "$2" in
	todo) OPT=f75ad846 ;;
	progress) OPT=47fc9ee4 ;;
	review) OPT=ff406ab3 ;;
	done) OPT=98236657 ;;
	*) echo "status must be todo, progress, review or done" >&2; exit 1 ;;
esac
ITEM=$(gh project item-list 6 --owner adamsilverstein --format json --limit 200 \
	| python3 -c "import json,sys;print(next(i['id'] for i in json.load(sys.stdin)['items'] if i['content'].get('number')==int(sys.argv[1])))" "$1")
gh project item-edit --project-id "$PROJECT_ID" --id "$ITEM" --field-id "$FIELD_ID" --single-select-option-id "$OPT" >/dev/null
echo "#$1 -> $2"
