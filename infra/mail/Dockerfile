# The deploy stack's send-only mail server: Postfix submits and delivers, OpenDKIM signs, Dovecot
# only checks logins. Built from the repository root:
#
#   docker build -f infra/mail/Dockerfile -t armada-mail .
#
# The same image runs the one-off setup commands (mail-setup) that armada and compose_run.py use to
# create the CA, certificates, passwords and DKIM key on the host.
FROM debian:trixie-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0

# The reports Maildir is shared with the server container, which reads and deletes reports, so its
# owner has fixed IDs both sides can agree on.
ARG REPORTS_ID=2525
RUN groupadd --gid "$REPORTS_ID" armada-reports \
  && useradd --uid "$REPORTS_ID" --gid "$REPORTS_ID" --home-dir /var/mail/reports --no-create-home \
    --shell /usr/sbin/nologin armada-reports

# "No configuration" stops the postfix package writing a main.cf; ours replaces it below.
RUN echo 'postfix postfix/main_mailer_type select No configuration' | debconf-set-selections \
  && apt-get update \
  && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    postfix opendkim opendkim-tools dovecot-core openssl ca-certificates curl busybox \
  && rm -rf /var/lib/apt/lists/*

COPY infra/mail/rootfs/ /
RUN chmod 0755 /usr/local/bin/armada-mail-* /usr/local/bin/mail-setup /usr/local/bin/mail-send-test

EXPOSE 465
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=3 CMD ["armada-mail-healthcheck"]
ENTRYPOINT ["armada-mail-entrypoint"]
