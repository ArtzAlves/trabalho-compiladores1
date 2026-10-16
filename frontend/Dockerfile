# Frontend do AnalisaC: páginas estáticas servidas pelo nginx
FROM nginx:1.27-alpine

COPY default.conf /etc/nginx/conf.d/default.conf
COPY public/ /usr/share/nginx/html/

EXPOSE 80

HEALTHCHECK --interval=5s --timeout=3s --start-period=3s --retries=10 \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
