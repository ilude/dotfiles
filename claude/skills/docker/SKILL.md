---
name: docker
description: Apply the local container DNS suffix and Compose V2 conventions when working with Docker or Compose.
---

# Docker and Compose

- Use Compose V2 (`docker compose`), not `docker-compose`. Omit the top-level `version:` field.
- Use `.internal` for container DNS (for example, `DNS_DOMAIN=.internal`).
  Do not use `.local`, which conflicts with mDNS and Bonjour.
