# PTT AI Monitor POC

## Run with real backend API for system resources
Create `.env`

```env
VITE_USE_MOCK=false
```

If you want to run the backend locally, make sure a PostgreSQL server is available and update `DB_HOST` as needed.

- Use Docker Compose: `docker compose up -d`
- Or use a local Postgres instance and set `DB_HOST=localhost`

Example `.env` values:

```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=ptt_ai
DB_USER=postgres
DB_PASSWORD=postgres123
```
