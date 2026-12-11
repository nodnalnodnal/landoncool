FROM node:22-alpine
RUN apk add --no-cache git
WORKDIR /app
COPY server.js ./
COPY public ./public
ENV PORT=8080 DATA=/data CONTENT=/content
USER node
EXPOSE 8080
HEALTHCHECK --interval=60s --timeout=5s CMD wget -qO- http://127.0.0.1:8080/health || exit 1
CMD ["node", "server.js"]
