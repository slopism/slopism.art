#!/usr/bin/env bash
set -euo pipefail

# ── Slopism EC2 Deploy Script ────────────────────────────────────
# Pulls latest code from GitHub, builds Docker images on EC2, runs containers.
#
# Usage:
#   ./deploy.sh [ec2-public-ip] [key-file]
#
# Prerequisites:
#   - SSH key file (default: ~/.ssh/slopism-ec2.pem)
#   - EC2 instance with Docker + Docker Compose + git installed
#   - Repo cloned at /home/ec2-user/slopism
#   - Security group allows ports 22, 80

EC2_HOST="${1:-98.94.172.83}"
KEY_FILE="${2:-$HOME/.ssh/slopism-ec2.pem}"
EC2_USER="ec2-user"
REMOTE_DIR="/home/ec2-user/slopism"

echo "==> Deploying to $EC2_HOST"

# Run on EC2
ssh -i "$KEY_FILE" -o StrictHostKeyChecking=no "$EC2_USER@$EC2_HOST" bash -s <<'REMOTE'
  cd /home/ec2-user/slopism

  # Pull latest code
  echo "==> Pulling latest from GitHub..."
  git pull --ff-only origin main

  # Source env file if exists
  [ -f .env.prod ] && set -a && source .env.prod && set +a

  # Prune old images to free disk space before build
  echo "==> Pruning unused Docker images..."
  docker image prune -f

  # Build and start (--env-file needed for build ARGs like NEXT_PUBLIC_TURNSTILE_SITE_KEY)
  echo "==> Building images..."
  docker compose -f docker-compose.prod.yml --env-file .env.prod build

  echo "==> Starting containers..."
  docker compose -f docker-compose.prod.yml --env-file .env.prod up -d

  # Restart nginx to pick up new container IPs
  echo "==> Restarting nginx..."
  docker compose -f docker-compose.prod.yml restart nginx

  # Push schema
  echo "==> Pushing schema..."
  sleep 5
  docker compose -f docker-compose.prod.yml exec -T intake sh -c \
    'npx prisma db push --schema=/app/packages/db/prisma/schema.prisma --accept-data-loss 2>/dev/null || true'

  echo "==> Done! Services:"
  docker compose -f docker-compose.prod.yml ps
REMOTE

echo ""
echo "==> Deployed! Site: https://slopism.art"
echo "    Intake API: https://slopism.art/intake/"
