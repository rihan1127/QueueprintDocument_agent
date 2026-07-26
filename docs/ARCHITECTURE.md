# PrintFlow AI — System Architecture

## Important real-world note
A cloud backend cannot directly command a physical printer sitting inside a shop's LAN. Every real deployment of a system like this uses a **lightweight local "Printer Agent"** (a small Python/Node service running on a PC connected to the printers) that:
1. Long-polls or holds a WebSocket to the cloud API for jobs assigned to its shop.
2. Downloads the file from object storage.
3. Sends it to the OS print spooler (CUPS on Linux, or Windows Print API) with the requested options.
4. Reports back status (`PRINTING`, `COMPLETED`, `FAILED`) and heartbeats.

This is reflected in the architecture below as the `Printer Agent` component — everything else (queueing, locking, pricing, payment) lives in the cloud and is what this scaffold implements.

## 1. High-Level Architecture

```mermaid
flowchart TB
    subgraph Client
      QR[QR Code] --> WebApp[React PWA]
    end

    WebApp -->|REST + WS| Gateway[Nginx / API Gateway]
    Gateway --> API[FastAPI App Servers]
    API --> PG[(PostgreSQL)]
    API --> S3[(MinIO / S3 Object Storage)]
    API --> Redis[(Redis: cache, locks, pub/sub)]
    API --> Razorpay[Razorpay Payment Gateway]

    Redis --> Celery[Celery Workers - one queue per printer]
    Celery --> PG
    Celery --> S3
    Celery -->|assign job| Agent1[Printer Agent - Shop A]
    Celery -->|assign job| Agent2[Printer Agent - Shop B]
    Agent1 --> Printer1[(Physical Printer)]
    Agent2 --> Printer2[(Physical Printer)]

    API -->|WebSocket push| WebApp
    Celery -->|status events| Redis
    Redis -->|pub/sub| API

    Prometheus[Prometheus] --> API
    Prometheus --> Celery
    Grafana --> Prometheus
```

## 2. Component Responsibilities

| Component | Responsibility |
|---|---|
| **FastAPI App** | Stateless REST + WebSocket layer. Auth, validation, orchestration. Scales horizontally behind Nginx. |
| **PostgreSQL** | Source of truth: users, shops, printers, jobs, payments, invoices, audit log. |
| **Redis** | (a) Distributed lock per printer (`SETNX lock:printer:{id}`), (b) FIFO queue mirror per printer for O(1) ordering, (c) pub/sub for WebSocket fan-out across multiple API replicas, (d) Celery broker. |
| **MinIO/S3** | Uploaded PDFs and generated invoices. Never touches the DB. |
| **Celery Worker (per printer)** | Consumes `queue:printer:{id}`, holds the lock, drives job state machine, talks to Printer Agent. |
| **Printer Agent** | Local daemon at the shop bridging cloud queue → physical print spooler. |
| **Nginx** | TLS termination, reverse proxy, static file serving, rate limiting. |

## 3. Job State Machine

```mermaid
stateDiagram-v2
    [*] --> UPLOADED
    UPLOADED --> PRICED: page count + price calculated
    PRICED --> PENDING_PAYMENT: checkout initiated
    PENDING_PAYMENT --> QUEUED: payment verified (webhook)
    PENDING_PAYMENT --> CANCELLED: payment failed/timeout
    QUEUED --> ASSIGNED: smart assignment picks printer
    ASSIGNED --> PRINTING: printer lock acquired, agent starts
    PRINTING --> COMPLETED: agent reports success
    PRINTING --> PAUSED: printer goes offline mid-job
    PAUSED --> PRINTING: printer back online, resume
    PAUSED --> REASSIGNED: admin/system moves to another printer
    PRINTING --> FAILED: agent reports error, retries exhausted
    FAILED --> QUEUED: manual retry
    COMPLETED --> [*]
    CANCELLED --> [*]
```

## 4. Smart Printer Assignment (Sequence)

```mermaid
sequenceDiagram
    participant C as Customer
    participant API as FastAPI
    participant DB as PostgreSQL
    participant R as Redis

    C->>API: POST /jobs (options: color=true, duplex=true, paper=A4)
    API->>DB: fetch printers for shop where supports_color=true AND supports_duplex=true AND A4 in paper_sizes AND status=ONLINE
    API->>R: LLEN queue:printer:{id} for each candidate
    API->>API: pick min(queue_length), tiebreak by min(total_queued_pages)
    API->>DB: create PrintJob(printer_id=chosen, status=ASSIGNED)
    API->>R: RPUSH queue:printer:{chosen} job_id
    API-->>C: {printer: chosen, position: N, eta_minutes: X}
```

## 5. Queue Locking (Celery Worker Loop, per printer)

```mermaid
sequenceDiagram
    participant W as Celery Worker (Printer X)
    participant R as Redis
    participant DB as PostgreSQL
    participant A as Printer Agent

    loop every poll cycle
        W->>R: LPOP queue:printer:X (blocking pop)
        alt job available
            W->>R: SET lock:printer:X NX EX 600
            alt lock acquired
                W->>DB: UPDATE job SET status=PRINTING
                W->>A: dispatch job (file url, options)
                A-->>W: status update (COMPLETED/FAILED)
                W->>DB: UPDATE job SET status=result
                W->>R: DEL lock:printer:X
                W->>R: PUBLISH shop:{id} job_update
            else lock held (shouldn't happen, single worker per printer)
                W->>R: RPUSH job back to head of queue
            end
        end
    end
```

## 6. Multi-Tenancy Model
- Row-level scoping: every table with shop data carries `shop_id`; all queries filtered by the authenticated admin's shop(s).
- Super Admin bypasses shop filter via a separate permission scope, never a separate code path (same query builder, different filter injection) — avoids "two implementations drift" bugs.

## 7. Deployment Topology (Docker Compose → K8s-ready)

```mermaid
flowchart LR
    subgraph "Docker Compose (single VM) / K8s (scale-out)"
    N[Nginx] --> A1[FastAPI #1]
    N --> A2[FastAPI #2]
    A1 & A2 --> PG[(Postgres)]
    A1 & A2 --> RD[(Redis)]
    A1 & A2 --> MI[(MinIO)]
    RD --> CW1[Celery Worker: Printer 1]
    RD --> CW2[Celery Worker: Printer 2]
    RD --> CWn[Celery Worker: Printer N]
    end
```
Each printer gets a dedicated Celery queue name (`printer_{id}`) and can be scaled/restarted independently without affecting other printers' queues — this directly satisfies the "independent queue per printer, one job at a time" requirement.

## 8. Why this design meets the "never lose a request" requirement
1. Upload write goes to PostgreSQL inside a transaction before any Redis mirroring — DB is authoritative.
2. Redis queue is rebuildable from DB (`SELECT * FROM print_jobs WHERE status='QUEUED' AND printer_id=X ORDER BY created_at`) — a worker/Redis restart triggers a reconciliation job that repopulates Redis from Postgres.
3. Celery acks are `late-ack` (task is only removed from the broker after it completes), so a crashed worker mid-print re-delivers the task.
4. Idempotency key on job creation prevents duplicate submission from double-clicks/retries.
