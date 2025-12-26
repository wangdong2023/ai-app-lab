# 使用官方 Golang 镜像作为构建阶段
FROM golang:1.23-alpine AS builder

# 设置工作目录
WORKDIR /app

# 复制 go mod 文件并下载依赖（利用 Docker 缓存）
COPY go.mod go.sum ./
RUN go mod download

# 复制源码
COPY . .

# 构建二进制（CGO_ENABLED=0 确保静态链接）
RUN CGO_ENABLED=0 GOOS=linux go build -o mobile_use_mcp ./cmd/mobile_use_mcp/...

# 使用轻量级的 scratch 或 alpine 作为运行镜像
FROM alpine:latest

# 安装 ca-certificates（如果需要 HTTPS 调用外部 API）
RUN apk --no-cache add ca-certificates

WORKDIR /root/

# 从 builder 阶段复制二进制
COPY --from=builder /app/mobile_use_mcp .

# 暴露端口（文档用途，非强制）
EXPOSE 8901

# 启动命令
CMD ["./mobile_use_mcp", "-t", "streamable-http", "-p", "8901"]
