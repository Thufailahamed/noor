# Household Inventory & Maintenance

## Inventory
`household_inventory` records name, category, optional photo/receipt media references, purchase date/price minor units/currency, warranty expiry, serial number, maintenance notes, home location, ownership and private/shared visibility. Serial numbers and receipt media IDs are returned only to the owner even when an item is shared (partner sees them as null). Only the owner can edit/delete. API supports private metadata export; binary export uses the existing authorized media pipeline.

## Maintenance
`household_maintenance` records title, category, description, optional linked inventory item, last/next service dates, recurrence, estimated cost/currency, provider notes, owner, reminder flag and status. `household_service_records` stores user-entered service history (date, cost, provider, notes, receipt media). Adding a record optionally updates last service date and next date using calendar-safe cadence addition. Daily cron creates one-time reminders for due maintenance/doc renewals (idempotent by source type/id). No unsafe technical repair instructions are provided; users record their own service history.

## Limits
Receipt/serial encryption at rest beyond Cloudflare/D1 storage controls is not implemented; no maintenance attachment upload UI yet; no inventory export UI (API field visibility enforced).
