# Shopify Shipping Rules

A custom Shopify app for advanced shipping rate management. Create conditional rates, free shipping thresholds, and local delivery zones with a beautiful Polaris UI.

## Features

- **Conditional Rates** — Set different rates based on cart total, weight, destination, or product tags
- **Free Shipping Thresholds** — Automatically apply free shipping when conditions are met
- **Local Delivery Zones** — Define delivery zones by postal code with custom rates
- **Shipping Calculator** — Preview exactly what customers will see at checkout
- **Priority System** — Rules evaluated in priority order (highest first)
- **Enable/Disable** — Toggle rules on/off without deleting them

## Tech Stack

- **Remix** — Shopify's recommended app framework
- **Polaris** — Shopify's design system for admin UI
- **SQLite (WAL mode)** — Fast, reliable local database via better-sqlite3
- **TypeScript** — Full type safety
- **Shopify Carrier Service API** — Real-time rate calculation at checkout

## Quick Start

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Open http://localhost:3000/rules
```

## Creating Rules

### Conditional Rate Example
Create a rule that charges $10 for orders under 5kg, $20 for heavier orders:

1. Create rule → "Standard Shipping (Light)"
2. Add condition: Weight < 5 kg
3. Add rate: "Standard" at $10.00

### Free Shipping Threshold
Free shipping on orders over $100:

1. Create rule → "Free Shipping Over $100"
2. Type: Free Shipping Threshold  
3. Add condition: Cart Total >= 100
4. Add rate: "Free Standard Shipping"

### Local Delivery Zone
$5 delivery for downtown area:

1. Create rule → "Downtown Local Delivery"
2. Type: Local Delivery Zone
3. Add zone: "Downtown", postal codes: "10001,10002,10003", fee: $5

## Shopify Integration

### Register as Carrier Service

```graphql
mutation {
  carrierServiceCreate(input: {
    name: "Custom Shipping Rules"
    callbackUrl: "https://your-app.com/api/carrier-service"
    supportsServiceDiscovery: true
  }) {
    carrierService {
      id
    }
    userErrors {
      field
      message
    }
  }
}
```

### API Endpoint

The app exposes `/api/carrier-service` which accepts Shopify's standard rate request format and returns calculated rates based on your rules.

## Condition Types

| Type | Operators | Example Value |
|------|-----------|---------------|
| Cart Total | =, !=, >, <, >=, <= | `100` |
| Weight | =, !=, >, <, >=, <= | `5` (kg) |
| Destination | =, !=, contains, starts_with | `country:US`, `province:CA` |
| Product Tag | =, !=, contains | `fragile` |
| Postal Code | =, starts_with, in_list | `90210`, `901,902,903` |

## Database

Uses SQLite with WAL mode for optimal performance. Database file: `shipping-rules.db`

Tables:
- `shipping_rules` — Rule definitions
- `rule_conditions` — Conditions for each rule
- `shipping_rates` — Rate options for conditional/free shipping rules
- `local_delivery_zones` — Zone definitions for local delivery rules

## Development

```bash
# Type checking
npm run typecheck

# Production build
npm run build

# Start production server
npm start
```

## License

MIT
