# Backend do AnalisaC (Node.js + Express)
FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

# Instala as dependências a partir do package-lock.json (instalação reproduzível)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copia o código da aplicação
COPY src ./src

# A imagem oficial do Node já traz o usuário sem privilégios "node"
USER node

EXPOSE 3000

HEALTHCHECK --interval=5s --timeout=3s --start-period=5s --retries=10 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/saude').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "src/server.js"]
