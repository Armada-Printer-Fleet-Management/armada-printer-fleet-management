#!/usr/bin/env bash
# A recipient's mail server for the mail test suite, run from the armada-mail image. It accepts
# mail for one domain on port 25 into a Maildir, and has OpenDKIM verify each message against the
# sender's test key, recording the result in an Authentication-Results header.
#
#   RECIPIENT_DOMAIN  the domain it accepts mail for
#   RECIPIENT_TLS     yes to offer STARTTLS (and so accept our mail), no to offer none
set -euo pipefail

domain=${RECIPIENT_DOMAIN:?}
tls=${RECIPIENT_TLS:-yes}

# Its own throwaway certificate: our Postfix encrypts without verifying a recipient's certificate.
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -days 2 -subj "/CN=$domain" \
  -keyout /run/recipient-key.pem -out /run/recipient-cert.pem 2>/dev/null

cat >/etc/postfix/main.cf <<EOF
compatibility_level = 3.10
maillog_file = /dev/stdout
inet_protocols = ipv4
myhostname = mx.$domain
mydestination =
mynetworks = 0.0.0.0/0
virtual_mailbox_domains = $domain
virtual_mailbox_base = /var/mail
virtual_mailbox_maps = static:inbox/
virtual_uid_maps = static:2525
virtual_gid_maps = static:2525
smtpd_relay_restrictions = permit_mynetworks, reject
smtpd_milters = unix:/var/spool/postfix/opendkim/opendkim.sock
milter_default_action = accept
EOF
if [ "$tls" = yes ]; then
  postconf -e smtpd_tls_security_level=may smtpd_tls_cert_file=/run/recipient-cert.pem \
    smtpd_tls_key_file=/run/recipient-key.pem
else
  postconf -e smtpd_tls_security_level=none
fi
# Debian's default master.cf: smtpd on port 25 and the usual services.
cp /usr/share/postfix/master.cf.dist /etc/postfix/master.cf
sed -i -E 's/^([a-z]+ +(unix|inet|unix-dgram) +[-n] +[-n] +)y/\1n/' /etc/postfix/master.cf
install -d -m 0700 -o armada-reports -g armada-reports /var/mail/inbox

install -d -m 0750 -o opendkim -g postfix /var/spool/postfix/opendkim
cat >/run/opendkim.conf <<EOF
Mode v
Syslog yes
Socket local:/var/spool/postfix/opendkim/opendkim.sock
UMask 007
UserID opendkim:postfix
TestPublicKeys /keys/test-public-keys
AlwaysAddARHeader yes
AuthservID mx.$domain
EOF

busybox syslogd -n -O - &
opendkim -f -x /run/opendkim.conf &
exec postfix start-fg
