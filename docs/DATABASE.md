# PrintFlow AI — Database Design

## ER Diagram

```mermaid
erDiagram
    USER ||--o{ SHOP : "owns (shop_admin)"
    SHOP ||--o{ PRINTER : has
    SHOP ||--o{ PRICING_RULE : has
    SHOP ||--o{ PRINT_JOB : receives
    PRINTER ||--o{ PRINT_JOB : processes
    USER ||--o{ PRINT_JOB : submits
    PRINT_JOB ||--|| DOCUMENT : references
    PRINT_JOB ||--o| PAYMENT : "paid by"
    PAYMENT ||--o| INVOICE : generates
    PRINT_JOB ||--o{ NOTIFICATION : triggers
    USER ||--o{ AUDIT_LOG : performs

    USER {
        uuid id PK
        string email
        string phone
        string password_hash
        enum role "SUPER_ADMIN, SHOP_ADMIN, CUSTOMER"
        bool is_active
        timestamp created_at
    }
    SHOP {
        uuid id PK
        uuid owner_id FK
        string name
        string shop_code UK
        string qr_code_url
        string address
        bool is_active
        timestamp created_at
    }
    PRINTER {
        uuid id PK
        uuid shop_id FK
        string name
        bool supports_color
        bool supports_duplex
        json paper_sizes
        bool is_large_format
        enum status "ONLINE, OFFLINE, PAUSED, MAINTENANCE"
        timestamp last_heartbeat
    }
    PRICING_RULE {
        uuid id PK
        uuid shop_id FK
        enum color_mode "BW, COLOR"
        enum sided_mode "SINGLE, DUPLEX"
        string paper_size
        decimal price_per_page
        int version
        timestamp effective_from
    }
    DOCUMENT {
        uuid id PK
        uuid uploaded_by FK
        string storage_key
        string original_filename
        int page_count
        bigint file_size_bytes
        string checksum_sha256
        timestamp uploaded_at
    }
    PRINT_JOB {
        uuid id PK
        uuid shop_id FK
        uuid printer_id FK
        uuid document_id FK
        uuid customer_id FK
        int copies
        enum color_mode
        enum sided_mode
        string paper_size
        string page_range
        enum orientation
        int effective_pages
        decimal total_price
        enum status
        int queue_position
        string idempotency_key UK
        timestamp created_at
        timestamp started_at
        timestamp completed_at
    }
    PAYMENT {
        uuid id PK
        uuid print_job_id FK
        string gateway "razorpay"
        string gateway_order_id
        string gateway_payment_id
        decimal amount
        enum status "CREATED, SUCCESS, FAILED, REFUNDED"
        json raw_webhook_payload
        timestamp created_at
    }
    INVOICE {
        uuid id PK
        uuid payment_id FK
        string invoice_number UK
        string pdf_storage_key
        timestamp issued_at
    }
    NOTIFICATION {
        uuid id PK
        uuid print_job_id FK
        uuid user_id FK
        enum type
        string message
        bool is_read
        timestamp created_at
    }
    AUDIT_LOG {
        uuid id PK
        uuid user_id FK
        string action
        string entity_type
        uuid entity_id
        json metadata
        timestamp created_at
    }
```

## Key Indexing Strategy
- `print_job (shop_id, status)` — dashboard queries.
- `print_job (printer_id, status, created_at)` — FIFO queue rebuild from DB.
- `print_job (idempotency_key)` UNIQUE — prevents duplicate submission.
- `printer (shop_id, status)` — smart assignment candidate lookup.
- `shop (shop_code)` UNIQUE — QR code resolution.

## Why PDFs are never in the DB
Object storage (MinIO/S3) is used for `documents.storage_key` and `invoices.pdf_storage_key`. Postgres only ever stores metadata + short-lived pre-signed URLs are generated on demand. This keeps the DB small, fast to back up, and avoids bloating WAL/replication with binary blobs.
