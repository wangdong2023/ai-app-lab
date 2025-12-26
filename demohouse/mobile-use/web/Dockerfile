# 使用官方 Node.js LTS 镜像作为基础
FROM node:20-alpine AS base

# 设置工作目录
WORKDIR /app

# 安装依赖阶段（利用缓存加速构建）
FROM base AS deps
COPY package.json yarn.lock* pnpm-lock.yaml* ./
# 根据你使用的包管理器取消注释对应行：
RUN if [ -f yarn.lock ]; then yarn install --frozen-lockfile; \
    elif [ -f pnpm-lock.yaml ]; then corepack enable pnpm && pnpm install --frozen-lockfile; \
    else npm ci; fi

# 构建阶段
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# 注意：.env 不应被 COPY 进来（确保 .dockerignore 包含 .env）
# 如果你需要在构建时使用环境变量（如 NEXT_PUBLIC_ 开头的），可以通过 --build-arg 传入
RUN npm run build

# 生产运行阶段
FROM base AS runner
WORKDIR /app

# 创建非 root 用户以提高安全性
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs
USER nextjs

# 复制必要的文件
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# 暴露端口（Next.js 默认 3000）
EXPOSE 3000

# 启动命令
ENV PORT=3000
CMD ["node", "server.js"]