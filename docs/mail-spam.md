# Mail: Gmail -> our domain landing in Spam

## Cause
Inbound mail is classified by Stalwart's own spam filter. Its configuration lives only on the server
(`/opt/triad-vision/data/mail/etc`, not in this repo), so nothing here can lower its scores directly. Mail from
big providers that fully passes SPF/DKIM/DMARC still collects points for a young domain/mailbox with no sender
history (Bayes/reputation start empty) and reaches the Junk threshold, so Stalwart files it in `Junk`.

## What changed in the repo (no production change)
- `server/src/lib/mail/junkRescue.ts` + `sync.ts`: when a NEW message arrives in the Junk folder of one of OUR
  mailboxes and our own `Authentication-Results` header says `dmarc=pass` (or spf+dkim pass) for a gmail.com /
  outlook / hotmail / yahoo / icloud / yandex / mail.ru / proton From domain, and the X-Spam score is not extreme
  (<= 12), the sync stores it in the Inbox and moves it there on the server (rules, notifications and triage run
  as for any inbox mail). Headers written by the sender are ignored (authserv-id must be our domain).
- "Spam deyil" is one click in the reading pane (Junk folder): moves the message to the Inbox, remembers the
  sender (`MailTrustedSender`, per mailbox) so new mail from it skips Junk, and the server-side move out of Junk
  also trains Stalwart's classifier. Messages a user moved to Junk by hand are never brought back.

## Optional server-side tuning (manual, Stalwart WebUI through the SSH tunnel)
Spam filter -> raise the Junk threshold a little or add allow rules for `dmarc=pass` from the providers above.
