#!/bin/bash
set -e

SERVER="root@195.201.98.136"
APP_DIR="/home/recipes-app/recipes-app"
SERVICE="recipes-app-backend"

echo "Deploying to $SERVER..."

ssh "$SERVER" bash << EOF
set -e

echo "==> Pulling latest code..."
cd $APP_DIR
git pull

echo "==> Building frontend..."
cd $APP_DIR/frontend
npm run build

echo "==> Restarting backend service..."
systemctl restart $SERVICE

echo "==> Verifying service status..."
systemctl is-active $SERVICE && echo "Service is running." || echo "WARNING: Service may not be running!"
EOF

echo "Deployment complete."
