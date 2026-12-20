# Pantry Management

- Optional per-couple `pantry_items`: name, quantity, unit, category (deterministic dictionary), expiry date, storage location, purchase date, minimum desired quantity and notes.
- Quantities are manual estimates; the API returns a notice that no food-safety guarantee is made. `POST /life/pantry/:id/consume` requires an explicit `amount` or `confirmQuantity`, rejects using more than recorded, and updates quantity with version increments.
- Low-stock filter: minimum quantity is set and recorded quantity ≤ minimum. `POST /life/pantry/low-stock/add-to-list` adds needed items to the default shared shopping list, skipping unchecked duplicates by normalized name.
- Expiring-soon hints compare `expires_on` to today + 7 days (display only; not a safety claim).
- Barcode lookup endpoint `/life/product-lookup` is a prepared integration point and currently returns `available:false` because no licensed product data provider is configured. No paid API dependency was added.
