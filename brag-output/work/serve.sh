cd /home/user/Pivotal-Pro-AI/backend
export DATABASE_URL=postgresql://pivotal:pivotal@localhost:5432/brag_demo JWT_SECRET=$(head -c 32 /dev/urandom | base64) PORT=3300 AUTH_RATE_LIMIT_PER_MINUTE=100
npm run migrate 2>&1 | tail -1
exec node dist/main
