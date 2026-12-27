# Welcome Kit Distribution & Inventory — Backend API Contract

## Overview
This document specifies the REST endpoints and relational schema for persisting **Welcome Kit** items, templates, student distributions, pending item fulfillments, and stock transactions across academy branches.

## Core Entities

### `inventory.kit_items`
- `item_id` (UUID, PK)
- `tenant_id` (UUID, FK)
- `name` (TEXT)
- `sku` (TEXT, unique per tenant)
- `item_type` (`Uniform` | `Equipment` | `Stationery` | `Merchandise` | `ID & Docs`)
- `has_sizes` (BOOLEAN)
- `sizes` (TEXT[])
- `unit_cost` (NUMERIC(12,2))
- `reorder_level` (INT)
- `active` (BOOLEAN)

### `inventory.kit_branch_stock`
- `stock_id` (UUID, PK)
- `item_id` (UUID, FK)
- `branch_id` (UUID, FK)
- `size_key` (TEXT, `'default'` when unsized)
- `quantity` (INT, CHECK `quantity >= 0`)
- UNIQUE (`item_id`, `branch_id`, `size_key`)

### `inventory.kit_templates`
- `template_id` (UUID, PK)
- `tenant_id` (UUID, FK)
- `name` (TEXT)
- `category` (`tuition` | `sports` | `karate` | `dance` | `music` | `creative`)
- `program_ids` (UUID[])
- `items` (JSONB: `[{ itemId, qty, required }]`)
- `kit_fee_mode` (`Included in fee` | `Charged separately`)
- `kit_fee` (NUMERIC(12,2))
- `is_default` (BOOLEAN)
- `active` (BOOLEAN)

### `inventory.kit_distributions`
- `distribution_id` (UUID, PK)
- `tenant_id` (UUID, FK)
- `student_id` (UUID, FK)
- `program_id` (UUID, nullable)
- `branch_id` (UUID, FK)
- `template_id` (UUID, FK)
- `issued_by` (TEXT)
- `status` (`Not Assigned` | `Pending` | `Partially Issued` | `Fully Issued`)
- `items` (JSONB: `[{ itemId, size, qtyRequired, qtyIssued, status, issuedAt, note }]`)
- `acknowledged_by_guardian` (BOOLEAN)
- `created_at` (TIMESTAMPTZ)

### `inventory.stock_transactions`
- `transaction_id` (UUID, PK)
- `tenant_id` (UUID, FK)
- `item_id` (UUID, FK)
- `branch_id` (UUID, FK)
- `size_key` (TEXT)
- `tx_type` (`Stock In` | `Issued` | `Returned` | `Adjustment` | `Damaged`)
- `qty` (INT)
- `balance_after` (INT)
- `reference` (TEXT)
- `actor_name` (TEXT)
- `tx_date` (TIMESTAMPTZ)
- `note` (TEXT)

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/welcome-kit/items` | List kit items & per-branch/size stock |
| `POST` | `/api/v1/welcome-kit/items` | Create new kit item with opening stock |
| `POST` | `/api/v1/welcome-kit/stock/in` | Record Stock In (supplier, bill no, per-size qty) |
| `POST` | `/api/v1/welcome-kit/stock/adjust` | Adjust or mark Damaged stock |
| `GET` | `/api/v1/welcome-kit/templates` | List templates filtered by category/program |
| `POST` | `/api/v1/welcome-kit/templates` | Create template |
| `PATCH` | `/api/v1/welcome-kit/templates/:id` | Edit / toggle active / set default |
| `GET` | `/api/v1/welcome-kit/distributions` | List distributions (filter by status, branch, program, studentId) |
| `POST` | `/api/v1/welcome-kit/distributions` | Issue kit (full or partial), deduct stock & log transactions atomically |
| `POST` | `/api/v1/welcome-kit/distributions/:id/issue-pending` | Issue one or more pending items when stock arrives |
| `PATCH` | `/api/v1/welcome-kit/distributions/:id/pending-item` | Change size or mark item not required |
| `GET` | `/api/v1/welcome-kit/transactions` | Stock History ledger |
