#!/usr/bin/env sh

# Abort on errors
set -e

SOURCE_DIR="public/images/"
REMOTE_HOST="nyx"
REMOTE_PATH="/srv/cdn/dracaufeu/images/"
DESTINATION="$REMOTE_HOST:$REMOTE_PATH"

echo "Ensuring remote directory exists..."
ssh "$REMOTE_HOST" "mkdir -p $REMOTE_PATH"

echo "Syncing images from $SOURCE_DIR to $DESTINATION..."

# Using rsync directly for better performance and reliability.
# -a: archive mode (preserves permissions, symlinks, etc.)
# -v: verbose
# -z: compress during transfer
# --copy-links: cards-by-set, packs and sets are links to pokemon-tcg-database, send what they
#   point to. Sent as links, they cannot replace the directories of the server: rsync fails.
# --progress: show progress
rsync -avz --copy-links --exclude=.DS_Store --progress "$SOURCE_DIR" "$DESTINATION"

echo "Upload complete!"
