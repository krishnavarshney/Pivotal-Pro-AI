cd "${APP:-$(dirname "$0")/../..}"; export DATABASE_URL=postgresql://pivotal:pivotal@localhost:5432/brag_rec JWT_SECRET=$(head -c 24 /dev/urandom|base64) PORT=3300 AUTH_RATE_LIMIT_PER_MINUTE=1000
exec npm start
