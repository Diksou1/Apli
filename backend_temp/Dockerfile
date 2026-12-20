# Overlay solo saas.js (purga total Neon+Firestore+Storage+Auth) sobre la revisión actual.
FROM southamerica-east1-docker.pkg.dev/cubic-9dfb1/cloud-run-source-deploy/iconos-crm-backend@sha256:e4c25a8fd5ba5cdd7730733ec03c9a82172ff621b90f92238f8b66a1f1b30df7

WORKDIR /app
COPY dist/routes/saas.js /app/dist/routes/saas.js
ENV PORT=8080
ENV NODE_ENV=production
EXPOSE 8080
CMD ["node", "dist/index.js"]
