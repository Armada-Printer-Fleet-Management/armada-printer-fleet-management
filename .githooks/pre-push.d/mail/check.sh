# ── Mail server image (infra/mail) ───────────────────────────────────────────
if [ -f infra/mail/Dockerfile ]; then
  require "mail: shellcheck" shellcheck shellcheck infra/mail/rootfs/usr/local/bin/* infra/mail/test/*.sh
  # Starts real mail servers and waits out a queue lifetime: about five minutes.
  require_exhaustive "mail: test suite" docker bash infra/mail/test/run.sh
else
  NA+=("mail")
fi
