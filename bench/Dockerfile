# pearl needs these tools in every task image.
FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends bash ca-certificates curl git gcc make nodejs npm python3 && rm -rf /var/lib/apt/lists/*
COPY project/ /app/
WORKDIR /app
RUN git init -q -b main && git add -A && git -c user.name=Fixture -c user.email=fixture@example.com commit -q -m "chore: start"
