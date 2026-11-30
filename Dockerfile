FROM node:22-alpine

WORKDIR /app

# Copy application files (zero npm dependencies, zero secret keys required)
COPY package.json server.mjs index.html styles.css manifest.json pitch-deck.html ./
COPY src ./src

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000

EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=3s --start-period=3s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.mjs"]
