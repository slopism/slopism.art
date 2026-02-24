#!/usr/bin/env bash
set -euo pipefail

# ── Slopism EC2 Deploy Script ────────────────────────────────────
# Builds Docker images locally, pushes code to EC2, runs containers.
#
# Usage:
#   ./deploy.sh <ec2-public-ip> [key-file]
#
# Prerequisites:
#   - SSH key file (default: ~/.ssh/slopism-ec2.pem)
#   - EC2 instance with Docker + Docker Compose installed
#   - Security group allows ports 22, 80

EC2_HOST="${1:?Usage: ./deploy.sh <ec2-ip> [key-file]}"
KEY_FILE="${2:-$HOME/.ssh/slopism-ec2.pem}"
EC2_USER="ec2-user"
REMOTE_DIR="/home/ec2-user/slopism"

echo "==> Deploying to $EC2_HOST"

# Sync project files (exclude heavy/unnecessary dirs)
echo "==> Syncing files..."
rsync -avz --progress \
  -e "ssh -i $KEY_FILE -o StrictHostKeyChecking=no" \
  --exclude='.git' \
  --exclude='node_modules' \
  --exclude='.next' \
  --exclude='dist' \
  --exclude='copilot' \
  --exclude='context' \
  --exclude='.claude' \
  --exclude='.coding-standards' \
  --exclude='*.tsbuildinfo' \
  ./ "$EC2_USER@$EC2_HOST:$REMOTE_DIR/"

# Run on EC2
echo "==> Building and starting containers..."
ssh -i "$KEY_FILE" -o StrictHostKeyChecking=no "$EC2_USER@$EC2_HOST" bash -s <<'REMOTE'
  cd /home/ec2-user/slopism

  # Source env file if exists
  [ -f .env.prod ] && set -a && source .env.prod && set +a

  # Build and start (--env-file needed for build ARGs like NEXT_PUBLIC_TURNSTILE_SITE_KEY)
  docker compose -f docker-compose.prod.yml --env-file .env.prod build
  docker compose -f docker-compose.prod.yml --env-file .env.prod up -d

  # Wait for postgres, then push schema + seed
  echo "==> Waiting for postgres..."
  sleep 5
  docker compose -f docker-compose.prod.yml exec -T intake sh -c \
    'npx prisma db push --schema=/app/packages/db/prisma/schema.prisma --accept-data-loss 2>/dev/null || true'

  echo "==> Done! Services:"
  docker compose -f docker-compose.prod.yml ps
REMOTE

echo ""
echo "==> Deployed! Site: http://$EC2_HOST"
echo "    Intake API: http://$EC2_HOST/intake/"
