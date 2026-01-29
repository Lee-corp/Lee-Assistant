#!/bin/bash 

echo -n "Do you want to create a new changeset before committing? (y/N): "
read -r answer

case $answer in
    [Yy]* ) 
        ;;
    * ) 
        echo "Proceeding with the commit without creating a changeset."
        exit 0
        ;;
esac

SCRIPT_OUTPUT=$(mktemp)
if [[ "$(uname)" == "Darwin" ]]; then
    # macOS: BSD script syntax
    script -q "$SCRIPT_OUTPUT" pnpm changeset
    CHANGESET_EXIT_CODE=$?
else
    # Linux: GNU script syntax
    script -q -c "pnpm changeset" "$SCRIPT_OUTPUT"
    CHANGESET_EXIT_CODE=$?
fi
CHANGESET_EXIT_CODE=$?

if [ $CHANGESET_EXIT_CODE -eq 0 ]; then
    # Read the captured output
    CHANGESET_OUTPUT=$(cat "$SCRIPT_OUTPUT" | tail -3 | head -1)

    CHANGESET_FILE=$(echo "$CHANGESET_OUTPUT" | cut -d" " -f4 | sed 's/\x1B\[[0-9;]*m//g; s/\r//g;')
    
    if [ -n "$CHANGESET_FILE" ]; then
        RELATIVE_CHANGESET_FILE=$(realpath --relative-to="$(pwd)" "$CHANGESET_FILE")
        git add "$RELATIVE_CHANGESET_FILE"
        echo "[+] Added changeset file: $RELATIVE_CHANGESET_FILE"
    fi
fi

rm -f "$SCRIPT_OUTPUT"
exit $CHANGESET_EXIT_CODE

