FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src ./src
RUN mkdir -p /app/data

ENV NODE_ENV=production
ENV PORT=3100
ENV MALL_DB_PATH=/app/data/mall.db

EXPOSE 3100

CMD ["node", "src/bootstrap.js"]
