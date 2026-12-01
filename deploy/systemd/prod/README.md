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

- `kanji-offsite-backup` — nightly 03:45 UTC, `offsite_backup.py`: a fresh backup
  copied to the owner's Google Drive through the rclone remote `kanji-gdrive-crypt:`
  (a `crypt` remote over a `drive` remote with scope `drive.file`, so rclone sees only
  the files it created), then copies older than 60 days are deleted. The remote name is
  in `/etc/kanji/offsite-backup.env`; the credentials and the crypt password are in
  `/home/ubuntu/.config/rclone/rclone.conf` and never in this repo. **Keep the crypt
  password somewhere other than this VM**: without it the Drive copies cannot be read.
  Enable only once `rclone lsf kanji-gdrive-crypt:` works:
  `sudo systemctl enable --now kanji-offsite-backup.timer`.

Restoring from Drive: `rclone copy kanji-gdrive-crypt:kanji-YYYYMMDD-HHMMSS.db backups/`
on a machine with the same rclone config, then `restore_backup.py` as in DEPLOY_README.md.
