# Prod systemd units (kumiji.kermit.is-a.dev, /opt/kanji)

Reference copies of the units installed on the prod VM; the live files are in
`/etc/systemd/system/`. Installed 2026-12-01, after it turned out prod had run no
scheduled job at all since the 2026-09-20 move (the dev box still had the originals).

```bash
sudo cp /opt/kanji/deploy/systemd/prod/kanji-*.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now kanji-db-backup.timer kanji-pageview-prune.timer
systemctl list-timers 'kanji-*'
```

- `kanji-db-backup` — nightly 03:15 UTC, `backup_db.py`: SQLite online backup plus
  an uploads archive into `backend/backups/`, 14-day retention. Same host only.
- `kanji-pageview-prune` — weekly, `prune_page_views.py`: rolls up and deletes
  `page_views` rows older than 90 days, whole UTC days only.

Not installed yet: an off-host copy (`offsite_backup.py`). It needs an `rclone` remote
chosen and configured by the owner, credentials outside this repo; see
DEPLOY_README.md, "Scheduled backup and tested restore".
