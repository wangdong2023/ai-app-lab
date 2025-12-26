# 使用官方 Python 3.11 镜像（可按需调整版本）
FROM python:3.11-slim AS base

# 设置工作目录
WORKDIR /app

# 安装 uv（Astral 的超快 Python 包工具）
RUN pip install --no-cache-dir uv

# 复制依赖声明文件
COPY pyproject.toml uv.lock ./

# 安装依赖到 .venv（使用 uv）
RUN uv venv --python 3.11 \
    && uv pip install --system -e .

# 创建非 root 用户
RUN addgroup --system app && adduser --system --ingroup app app

# 切换到非 root 用户
USER app

# 复制应用代码（注意：.env 不应被 COPY，确保有 .dockerignore）
COPY --chown=app:app . .

# 暴露端口（根据你的 settings.server.port，默认可能是 8000）
EXPOSE 8000

# 启动命令
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]