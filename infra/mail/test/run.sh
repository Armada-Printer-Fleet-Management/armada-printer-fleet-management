#!/usr/bin/env bash
# The mail server's test suite. Builds the armada-mail image, starts it beside two recipients'
# mail servers (one with TLS, one without), and checks submission, delivery, DKIM, delivery
# reports, hold mode and the container's lifecycle, then the dev stack's Mailpit. Needs Docker;
# takes about five minutes, mostly waiting out the shortened queue lifetime.
#
#   bash infra/mail/test/run.sh
set -euo pipefail
# Git Bash would otherwise rewrite the container paths in docker's arguments.
export MSYS_NO_PATHCONV=1

# Docker on Windows wants C:/ paths; elsewhere a path is already right.
host_path() { if command -v cygpath >/dev/null; then cygpath -m "$1"; else printf '%s' "$1"; fi; }

here=$(host_path "$(cd "$(dirname "$0")" && pwd)")
repo=$(host_path "$(cd "$here/../../.." && pwd)")
work="$here/work"
compose=(docker compose -f "$here/compose.yaml")
dev_compose=(docker compose -p armada-mail-test-dev -f "$repo/infra/dev/compose.yaml" --env-file "$work/dev.env")
python_image=$(sed -n 's/^ *image: \(python:.*\)$/\1/p' "$here/compose.yaml")
random_hex() { od -An -N"$1" -tx1 /dev/urandom | tr -d ' \n'; }

# ── assertions ───────────────────────────────────────────────────────────────────────────────────

passed=0
pass() {
  passed=$((passed + 1))
  echo "ok: $*"
}
fail() {
  echo "FAIL: $*" >&2
  "${compose[@]}" logs --no-color --tail 60 postfix >&2 || true
  exit 1
}
check() {
  local what=$1
  shift
  if "$@"; then pass "$what"; else fail "$what"; fi
}
same() {
  [ "$1" = "$2" ] || fail "$3: expected '$2', got '$1'"
  pass "$3"
}
# Polls a condition until it holds, every two seconds.
wait_for() {
  local seconds=$1 what=$2 deadline
  shift 2
  deadline=$((SECONDS + seconds))
  until "$@"; do
    [ "$SECONDS" -lt "$deadline" ] || fail "timed out after ${seconds}s waiting until $what"
    sleep 2
  done
}
not() { ! "$@"; }
# Output is captured before grep reads it: grep -q on a pipe can stop the writer early and fail
# the pipeline under pipefail.
matches() {
  local pattern=$1 text
  shift
  text=$("$@") || true
  grep -qE -- "$pattern" <<<"$text"
}

# ── the stack under test ─────────────────────────────────────────────────────────────────────────

client() { "${compose[@]}" run --rm -T client "$@"; }
in_postfix() { "${compose[@]}" exec -T postfix "$@"; }
container() { "${compose[@]}" ps -q postfix; }
healthy() { [ "$(docker inspect -f '{{.State.Health.Status}}' "$(container)")" = healthy ]; }
restarts() { docker inspect -f '{{.RestartCount}}' "$(container)"; }
restarted_since() { [ "$(restarts)" -gt "$1" ]; }
recipient_up() { "${compose[@]}" exec -T recipient-tls postfix status >/dev/null 2>&1; }

log() { "${compose[@]}" logs --no-color postfix; }
has_log() { matches "$1" log; }
queue() { in_postfix postqueue -p; }
queue_empty() { matches 'Mail queue is empty' queue; }
queue_has_held() { matches '^[0-9A-F]+!' queue; }

inbox() { "${compose[@]}" exec -T "$1" sh -c 'cat /var/mail/inbox/new/* 2>/dev/null' || true; }
inbox_has() { matches "$2" inbox "$1"; }
inbox_count() { "${compose[@]}" exec -T "$1" sh -c 'ls /var/mail/inbox/new 2>/dev/null | wc -l' | tr -d ' \r'; }
inbox_at_least() { [ "$(inbox_count "$1")" -ge "$2" ]; }

reports() { in_postfix sh -c 'cat /var/mail/reports/new/* 2>/dev/null' || true; }
reports_have() { matches "$1" reports; }
report_count() { in_postfix sh -c 'ls /var/mail/reports/new 2>/dev/null | wc -l' | tr -d ' \r'; }
# A delivery report in the Maildir for an envelope ID, with a given action.
has_report() {
  matches . in_postfix sh -c "grep -l 'Original-Envelope-Id: $1' /var/mail/reports/new/* 2>/dev/null |
    xargs -r grep -l '^Action: $2'"
}
only_reports() {
  [ "$(in_postfix sh -c 'grep -L "report-type=delivery-status" /var/mail/reports/new/* | wc -l' | tr -d ' \r')" -eq 0 ]
}

# On Linux the setup containers write the work directory as root, so a container deletes it.
clear_work() {
  [ -d "$work" ] || return 0
  docker run --rm -v "$(host_path "$work"):/work" --entrypoint find armada-mail:test /work -mindepth 1 -delete \
    >/dev/null 2>&1 || true
  rm -rf "$work"
}

cleanup() {
  "${compose[@]}" --profile client down --volumes --remove-orphans >/dev/null 2>&1 || true
  if [ -f "$work/dev.env" ]; then
    "${dev_compose[@]}" down --volumes --remove-orphans >/dev/null 2>&1 || true
  fi
  clear_work
}
trap cleanup EXIT

# ── setup ────────────────────────────────────────────────────────────────────────────────────────

echo "Building armada-mail:test"
docker build --quiet -f "$repo/infra/mail/Dockerfile" -t armada-mail:test "$repo" >/dev/null
clear_work
mkdir -p "$work/ca" "$work/postfix/test" "$work/clients" "$work/keys"
server_password=$(random_hex 32)
cli_password=$(random_hex 32)
setup=(docker run --rm -i --network none --entrypoint mail-setup -e MAIL_DOMAIN=sender.test
  -v "$(host_path "$work/ca"):/ca" -v "$(host_path "$work/postfix"):/out"
  -v "$(host_path "$work/clients"):/clients" armada-mail:test)
"${setup[@]}" init >/dev/null
printf 'server %s\ncli %s\n' "$server_password" "$cli_password" | "${setup[@]}" passwd >/dev/null
# The recipients verify DKIM against this instead of DNS. One line with no spaces and no newline
# at the end: OpenDKIM's test key reader keeps everything after the name.
printf 'armada._domainkey.sender.test %s' "$("${setup[@]}" dkim-record </dev/null | tr -d ' ')" \
  >"$work/keys/test-public-keys"

# Test-only routing and timers, applied by the entrypoint after its own settings. Postmaster
# notices for every class are on, so the test sees that none of them reaches the Maildir.
cat >"$work/postfix/test/postconf" <<'EOF'
transport_maps = texthash:/etc/postfix/transport, texthash:/etc/armada-mail/test/transport
smtp_host_lookup = native
maximal_queue_lifetime = 2m
bounce_queue_lifetime = 2m
delay_warning_time = 1m
queue_run_delay = 10s
minimal_backoff_time = 10s
maximal_backoff_time = 20s
smtp_connect_timeout = 10s
smtp_helo_timeout = 15s
notify_classes = bounce, 2bounce, delay, resource, software
EOF
printf 'tls.test smtp:[recipient-tls]:25\nnotls.test smtp:[recipient-notls]:25\n' >"$work/postfix/test/transport"

"${compose[@]}" up --detach --wait postfix recipient-tls recipient-notls >/dev/null 2>&1 ||
  fail "the test stack did not start"

send() {
  client send --password "$server_password" --mail-from delivery-reports@sender.test \
    --header-from noreply@sender.test "$@"
}
send_as_cli() { client send --user cli --password "$cli_password" "$@"; }

# ── container ────────────────────────────────────────────────────────────────────────────────────

check "the image contains OpenDKIM's copyright file" \
  docker run --rm --entrypoint test armada-mail:test -s /usr/share/doc/opendkim/copyright

# ── submission ───────────────────────────────────────────────────────────────────────────────────

same "$(client plaintext)" no-greeting "a plaintext connection to 465 gets no greeting"
same "$(send --password wrong --to someone@tls.test)" auth-failed "a wrong password is refused"
check "...and nothing is queued" queue_empty
same "$(send --no-login --to someone@tls.test)" rejected-554 "sending without a login is refused"
check "...because the client is not logged in" has_log "Client host rejected: Access denied"
same "$(send_as_cli --mail-from delivery-reports@sender.test --to someone@tls.test)" rejected-553 \
  "a client cannot send as an address it does not own"
same "$(send --to delivery-reports@sender.test)" rejected-554 "nobody can send to the reports address"
check "...because it receives only delivery reports" has_log "This address receives only delivery reports"

# ── delivery, DKIM and reports ───────────────────────────────────────────────────────────────────

# Sent first, since their queue lifetime is what the suite waits out.
same "$(send --to user@notls.test --envid notls-1 --notify SUCCESS,FAILURE,DELAY)" accepted \
  "mail to a recipient server without TLS is accepted for delivery"
same "$(send_as_cli --mail-from noreply@sender.test --to other@notls.test)" accepted \
  "mail with another return address is accepted for delivery"

same "$(send --to user@tls.test --envid success-1 --notify SUCCESS,FAILURE,DELAY)" accepted \
  "mail to a recipient server with TLS is accepted"
wait_for 60 "the TLS recipient has the message" inbox_at_least recipient-tls 1
check "it arrives signed, and its DKIM signature verifies" inbox_has recipient-tls "dkim=pass"
wait_for 60 "the success report arrives" has_report success-1 relayed
check "the success report is our Postfix's own, written when the recipient's server accepted it" \
  reports_have "Reporting-MTA: dns; sender.test"

wait_for 60 "the no-TLS delivery is deferred" has_log "TLS is required, but was not offered by host recipient-notls"
pass "mail to a recipient server without TLS is deferred"
same "$(inbox_count recipient-notls)" 0 "nothing reached the recipient server without TLS"
wait_for 120 "the delay report arrives" has_report notls-1 delayed
pass "a deferred message produces a delay report with its envelope ID"

# ── lifecycle, while the queue lifetime runs out ─────────────────────────────────────────────────

check "Postfix logs to the container's output" has_log 'postfix/master\[[0-9]+\]: daemon started'
check "OpenDKIM logs to the container's output" has_log 'opendkim\[[0-9]+\]: OpenDKIM Filter'
check "Dovecot logs to the container's output" has_log 'Dovecot v2'

# Queued for a recipient that is down, so it is still in the queue when the processes are killed.
# Paused rather than stopped: a stopped container's name stops resolving, and Postfix rightly
# bounces mail for a host that does not exist instead of queueing it.
"${compose[@]}" pause recipient-tls >/dev/null 2>&1
same "$(send --to queued@tls.test)" accepted "mail is queued while its recipient is down"
wait_for 90 "the message to the paused recipient is deferred" has_log 'to=<queued@tls.test>.*status=deferred'
for process in opendkim dovecot postfix; do
  before=$(restarts)
  in_postfix sh -c "kill \$(cat /run/armada-mail/$process.pid)" || true
  wait_for 60 "the container restarts after $process stops" restarted_since "$before"
  wait_for 60 "the mail server is healthy again" healthy
  pass "when $process stops, the container exits and Docker restarts it"
done
check "...and it logs why it stopped" has_log 'a mail process .* stopped with status'
"${compose[@]}" unpause recipient-tls >/dev/null 2>&1
wait_for 30 "the TLS recipient is back" recipient_up
in_postfix postqueue -f
wait_for 90 "the queued message is delivered" inbox_has recipient-tls "queued@tls.test"
pass "mail queued before the restarts is still delivered"

stopped=$(container)
start=$SECONDS
"${compose[@]}" stop postfix >/dev/null 2>&1
took=$((SECONDS - start))
same "$(docker inspect -f '{{.State.ExitCode}}' "$stopped")" 0 "docker compose stop ends the mail server cleanly"
check "...within its 30 second stop timeout, not killed (took ${took}s)" test "$took" -lt 30
"${compose[@]}" start postfix >/dev/null 2>&1
wait_for 60 "the mail server is healthy after starting" healthy

# ── the end of the queue lifetime ────────────────────────────────────────────────────────────────

wait_for 240 "the no-TLS message bounces" has_report notls-1 failed
pass "deferred mail bounces at the queue lifetime, with a failure report"
# Postfix logs mail whose queue lifetime ran out as expired and returned to its sender.
check "...and the bounce is logged" has_log 'from=<delivery-reports@sender.test>, status=expired, returned to sender'
wait_for 60 "the other return address's message bounces" has_log 'from=<noreply@sender.test>, status=expired, returned to sender'
same "$(report_count)" 3 "the Maildir holds exactly the three expected reports"
check "every message in the Maildir is a delivery report" only_reports
check "the bounce for the other return address never reached it" not reports_have "other@notls.test"
check "...it was discarded" has_log 'postfix/discard\[[0-9]+\]: [0-9A-F]+: to=<noreply@sender.test>.*status=sent'
check "...and so were the postmaster notices" has_log 'postmaster non-delivery notification'

# ── hold ─────────────────────────────────────────────────────────────────────────────────────────

MAIL_SEND_MODE=hold "${compose[@]}" up --detach --wait postfix >/dev/null 2>&1
delivered=$(inbox_count recipient-tls)
same "$(send --to held@tls.test)" accepted "in hold, mail is still accepted"
check "...and goes to the hold queue" queue_has_held
sleep 20
same "$(inbox_count recipient-tls)" "$delivered" "in hold, nothing is delivered"
check "...and Postfix never connects to deliver it" not has_log 'to=<held@tls.test>.*relay='

# ── the dev stack's Mailpit ──────────────────────────────────────────────────────────────────────

# The dev compose file requires each of its settings, so each gets a throwaway value.
grep -oE '\$\{[A-Z_]+:\?\}' "$repo/infra/dev/compose.yaml" | sort -u |
  sed -E 's/\$\{([A-Z_]+):\?\}/\1=test/' >"$work/dev.env"
dev_password=$(random_hex 16)
sed -i "s/^MAIL_SERVER_PASSWORD=.*/MAIL_SERVER_PASSWORD=$dev_password/" "$work/dev.env"
"${dev_compose[@]}" up --detach --wait --build mailpit >/dev/null 2>&1 ||
  fail "the dev stack's Mailpit did not start"
dev_volume=armada-mail-test-dev_mail_dev_tls
dev_client() {
  docker run --rm --network armada-mail-test-dev_default -v "$(host_path "$here/client.py"):/client.py:ro" \
    -v "$dev_volume:/tls:ro" --entrypoint python "$python_image" /client.py "$@"
}
dev_send() {
  dev_client send --host mailpit --port 1025 --cafile /tls/ca.crt --mail-from noreply@armada.test \
    --to someone@example.org "$@"
}
same "$(dev_client plaintext --host mailpit --port 1025)" no-greeting "Mailpit gives a plaintext connection no greeting"
same "$(dev_send --password wrong)" auth-failed "Mailpit refuses a wrong password"
same "$(dev_send --password "$dev_password")" accepted "Mailpit accepts the dev login over TLS"
fingerprints() {
  docker run --rm -v "$dev_volume:/tls:ro" --entrypoint sh armada-mail:test -c \
    'openssl x509 -noout -fingerprint -sha256 -in /tls/ca.crt; openssl x509 -noout -fingerprint -sha256 -in /tls/cert.pem'
}
first=$(fingerprints)
"${dev_compose[@]}" up --detach --wait --force-recreate mailpit >/dev/null 2>&1
same "$(fingerprints)" "$first" "the dev CA and certificate are kept when the dev stack starts again"

echo
echo "All $passed mail checks passed."
