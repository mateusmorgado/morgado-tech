FROM node:20-slim
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY server.js a2ui.js admin.js limits.js ./
ENV NODE_ENV=production
CMD ["node","server.js"]
