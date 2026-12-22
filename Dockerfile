FROM node:22-slim

WORKDIR /app
COPY package.json package-lock.json* ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/

RUN npm install --workspaces --include-workspace-root

COPY packages ./packages
COPY apps/api ./apps/api
COPY apps/web ./apps/web
COPY tsconfig.json ./

RUN npm run build

ENV NODE_ENV=production
ENV PORT=10000
EXPOSE 10000

CMD ["node", "apps/api/dist/server.js"]
