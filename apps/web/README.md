# CacheCraft Web

Next.js client for CacheCraft.

For the full-stack setup, API documentation, environment variables, and monitoring stack, see the [root README](../../README.md).

## Requirements

- Node.js 24 is recommended. The Docker image uses Node 24.
- npm
- A running CacheCraft API

## Setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000.

### Environment

| Variable | Description |
| --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | Base URL of the API, including `/api`. Example: `http://localhost:4000/api` |

The value is read at build time by Next.js. Restart the dev server after changing it.

## Scripts

```bash
npm run dev       # Start the Next.js dev server
npm run build     # Production build with TypeScript checks
npm start         # Serve the production build
npm run lint      # ESLint
npx tsc --noEmit  # Standalone TypeScript check
```

## Routes

| Route | Access | Purpose |
| --- | --- | --- |
| `/` | Public | Landing page and upcoming events |
| `/events` | Public | Published event discovery with URL-backed filters |
| `/events/[eventId]` | Public | Event details, seating chart, and seat reservation |
| `/login`, `/register` | Guest | Authentication |
| `/dashboard` | Authenticated | Account overview |
| `/bookings` | Authenticated | Booking history |
| `/bookings/[bookingId]` | Authenticated | Booking details and cancellation |
| `/reservations` | Authenticated | Active reservation holds |
| `/reservations/[reservationId]` | Authenticated | Reservation countdown and checkout |
| `/account` | Authenticated | Profile and session settings |
| `/organizer` | Organizer | Organizer overview |
| `/organizer/events` | Organizer | Organizer event list |
| `/organizer/events/new` | Organizer | Create a draft event |
| `/organizer/events/[eventId]` | Organizer | Manage event, seats, and lifecycle actions |
| `/organizer/events/[eventId]/edit` | Organizer | Edit a draft or published event |

## Verification

```bash
npm run lint
npx tsc --noEmit
npm run build
```
