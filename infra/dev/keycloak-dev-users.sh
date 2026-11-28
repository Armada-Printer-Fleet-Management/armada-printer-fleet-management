#!/usr/bin/env bash
# Gives the armada realm one user per role, admin, staff and student, each signing in with
# <role>@example.com, its username, and DEV_USER_PASSWORD. Used by the development stack, and by
# e2e.ci.yml for the throwaway stack it tests; never by a deployed machine. Each user has a fixed ID,
# the subject the server's development data (apps/server/api/infrastructure/dev_data.py) stores for
# it. A user that already exists as it should is left alone, so restarting the stack changes
# nothing. Run it after the realm migrations, whose password policy DEV_USER_PASSWORD must meet.
set -euo pipefail

kcadm=/opt/keycloak/bin/kcadm.sh
config=/tmp/kcadm.config
realm=armada

declare -A user_ids=(
  [student]=00000000-0000-4000-8000-000000000110
  [staff]=00000000-0000-4000-8000-000000000111
  [admin]=00000000-0000-4000-8000-000000000112
)

"$kcadm" config credentials --config "$config" --server http://keycloak:8080/auth \
  --realm master --user "$KEYCLOAK_ADMIN_USERNAME" --password "$KEYCLOAK_ADMIN_PASSWORD"

# The ID of the user with exactly this username, or nothing.
user_named() {
  "$kcadm" get users --config "$config" -r "$realm" -q username="$1" -q exact=true \
    --fields id --format csv --noquotes
}

for role in admin staff student; do
  id=${user_ids[$role]}
  email=$role@example.com
  existing=$(user_named "$email")
  if [ "$existing" = "$id" ]; then
    echo "dev user $email already exists"
    continue
  fi
  # Made before users had fixed IDs or signed in with their email, so the server's data cannot
  # refer to it, or its username is the old one.
  for stale in "$existing" "$(user_named "$role")"; do
    if [ -n "$stale" ]; then
      "$kcadm" delete "users/$stale" --config "$config" -r "$realm"
      echo "replacing dev user $role, made before the current development data"
    fi
  done
  # Keycloak ignores a supplied ID when creating a user, but a partial import keeps it. Its name
  # is set because Keycloak's user profile asks for it at first sign-in otherwise.
  body=/tmp/dev-user-$role.json
  cat >"$body" <<EOF
{
  "ifResourceExists": "SKIP",
  "users": [
    {
      "id": "$id",
      "username": "$email",
      "enabled": true,
      "email": "$email",
      "emailVerified": true,
      "firstName": "Dev",
      "lastName": "$role"
    }
  ]
}
EOF
  "$kcadm" create partialImport --config "$config" -r "$realm" -f "$body" >/dev/null
  # A user left without its password or role would be skipped as existing on every later run.
  if ! "$kcadm" set-password --config "$config" -r "$realm" --username "$email" \
    --new-password "$DEV_USER_PASSWORD" ||
    ! "$kcadm" add-roles --config "$config" -r "$realm" --uusername "$email" --rolename "$role"; then
    "$kcadm" delete "users/$id" --config "$config" -r "$realm"
    echo "could not finish dev user $email, so it was removed; DEV_USER_PASSWORD must meet the" \
      "realm's password policy" >&2
    exit 1
  fi
  echo "created dev user $email"
done
