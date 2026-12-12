FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
# Rebuild and validate the published data files from raw/ (mounted at run time)
CMD ["bash", "scripts/refresh.sh"]
