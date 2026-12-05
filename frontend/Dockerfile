FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ARG VITE_API_URL=http://localhost:8000
ARG VITE_GITHUB_ISSUES_URL=https://github.com/hamzajscv/elvik-clip/issues
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_GITHUB_ISSUES_URL=$VITE_GITHUB_ISSUES_URL
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
# SPA fallback for HashRouter is not required, but harmless.
RUN printf 'server { listen 80; root /usr/share/nginx/html; index index.html; location / { try_files $uri $uri/ /index.html; } }\n' > /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
