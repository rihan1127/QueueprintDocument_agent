# PrintFlow AI — Software Requirements Specification (SRS)

## 1. Purpose
PrintFlow AI is a multi-tenant SaaS platform that lets customers upload documents, get an automatic page/price calculation, pay online, and have their job routed into the correct printer queue at a print shop — with no physical waiting line.

## 2. Scope
- Multi-shop, multi-printer, multi-admin platform.
- Customer self-service via QR code → web app (no native app required, PWA-capable).
- Automatic PDF page counting, pricing, smart printer assignment, FIFO queueing with printer-level locking, real-time status via WebSocket, payment gateway integration, notifications, and admin analytics.

## 3. Actors
| Actor | Description |
|---|---|
| Super Admin | Anthropic-style platform owner. Manages shops, subscriptions, global monitoring. |
| Shop Admin | Owns/operates a shop. Manages printers, pricing, queue, payouts. |
| Customer | Uploads and pays for print jobs. No login required for a single job (optional account for history). |
| System (Worker) | Celery worker per printer that executes the print job lifecycle. |

## 4. Functional Requirements

### 4.1 Authentication & Accounts
- FR-1: JWT access + refresh token auth for Admins and Super Admin.
- FR-2: Customers can use guest checkout (session token tied to job) or register for history.
- FR-3: RBAC enforced at API-route and row level (shop-scoped queries).

### 4.2 Shop & Printer Management
- FR-4: Shop Admin registers a shop, gets a unique `shop_code` and QR code (deep link `https://app/print/{shop_code}`).
- FR-5: Shop Admin adds printers with capabilities: `supports_color`, `supports_duplex`, `paper_sizes[]`, `max_paper_size`, `is_large_format`.
- FR-6: Each printer has an independent FIFO queue and can only process one job at a time (enforced via Redis distributed lock).

### 4.3 Document Upload & Pricing
- FR-7: Customer uploads PDF (validated: mimetype, max size, page-count sanity, malware scan hook).
- FR-8: System uses PyMuPDF to count pages and detect color usage per page (optional heuristic) and orientation.
- FR-9: Price = `pages_effective × copies × unit_price(color_mode, sided_mode, paper_size)`, where `pages_effective` accounts for page-range selection and duplex sheet-counting.
- FR-10: Price table is per-shop and versioned (price changes don't affect historical invoices).

### 4.4 Smart Printer Assignment
- FR-11: If job requires color and only some printers support color, candidate set = color-capable printers.
- FR-12: Among candidates that support the requested paper size/duplex, assign the printer with the **shortest current queue length** (ties broken by fewest total queued pages, then round-robin).
- FR-13: Customer may override auto-assignment and pick a specific printer manually.

### 4.5 Payment
- FR-14: Payment is mandatory before a job enters the queue. Supported: Razorpay (UPI, Cards, Netbanking, QR).
- FR-15: Job is created in `PENDING_PAYMENT` state; only moves to `QUEUED` on verified webhook/payment confirmation (never trust client-side "success" alone).
- FR-16: Invoice (PDF) auto-generated on payment success.

### 4.6 Queue Management
- FR-17: Jobs persist in PostgreSQL (`source of truth`) and are mirrored into a Redis list per printer for fast ordering (`queue:printer:{id}`).
- FR-18: A printer-specific Celery worker holds a Redis lock (`lock:printer:{id}`) while printing; only one job executes at a time per printer.
- FR-19: On completion/failure, the lock releases and the next FIFO job is dispatched automatically.
- FR-20: No job is ever dropped: all state transitions are DB transactions with idempotency keys; worker restarts resume from DB state, not memory.

### 4.7 Failure Handling
- FR-21: Heartbeat/health-check per printer (agent ping every 15s). Missed 3 beats → printer marked `OFFLINE`.
- FR-22: On `OFFLINE`, in-progress job is marked `PAUSED` (not failed), Shop Admin notified, and waiting jobs are re-evaluated for reassignment to a compatible online printer if the shop admin approves (or auto, per shop setting).
- FR-23: Retry policy: transient print failures retry up to N times with backoff before requiring manual intervention.

### 4.8 Real-Time & Notifications
- FR-24: WebSocket channel per shop (`/ws/shop/{id}`) and per job (`/ws/job/{id}`) pushes: queue position, ETA, printer status, payment status, job status.
- FR-25: Notifications (in-app + email/SMS webhook) fire on: job received, payment success, printing started, printing completed, ready for pickup, job failed.

### 4.9 Admin Dashboard
- FR-26: Real-time metrics: today's revenue, jobs (total/waiting/completed/failed), paper usage, most-used printer, avg wait time, printer online/offline map.

## 5. Non-Functional Requirements
| Category | Requirement |
|---|---|
| Performance | p95 API latency < 300ms; PDF page-count < 2s for 100-page doc |
| Scalability | 1000+ concurrent users, 100+ simultaneous print submissions, horizontal scaling of API + workers |
| Availability | 99.5% target; graceful degradation if payment gateway is down (queue holds job in PENDING_PAYMENT) |
| Security | TLS everywhere, JWT short-lived access tokens, RBAC, signed webhook verification, file-type allowlist, rate limiting, audit log of all admin actions |
| Data integrity | No PDF stored in DB (object storage only); DB is source of truth for queue state, Redis is a performance cache/lock layer |
| Observability | Structured logs, Prometheus metrics, Grafana dashboards, distributed tracing hooks |

## 6. Out of Scope (v1)
- Native mobile apps (PWA covers this).
- Multi-currency billing (INR-first via Razorpay; architecture allows adding Stripe later).
- Direct printer driver integration is abstracted behind a "Printer Agent" (a small local service/daemon at the shop that pulls jobs from the API and sends to the OS print spooler — this is the realistic bridge between cloud queue and physical hardware).
