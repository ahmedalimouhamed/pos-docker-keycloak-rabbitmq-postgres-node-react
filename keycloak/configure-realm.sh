#!/bin/bash
set -e

echo "Waiting for Keycloak to be ready..."
until curl -f http://localhost:8080/realms/master > /dev/null 2>&1; do
    sleep 5
done

echo "Keycloak is ready. Configuring realm..."

# Get admin token
TOKEN=$(curl -s -X POST \
  http://localhost:8080/realms/master/protocol/openid-connect/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "username=admin" \
  -d "password=admin" \
  -d "grant_type=password" \
  -d "client_id=admin-cli" | jq -r '.access_token')

# Create realm
curl -X POST \
  http://localhost:8080/admin/realms \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d @/opt/keycloak/realms/realm.json

echo "Realm configuration completed!"