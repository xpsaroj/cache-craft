# CacheCraft

CacheCraft is an event booking platform built as a practical learning project for exploring Redis, background jobs, caching, and observability. It supports event discovery, seat reservations, bookings, and organizer event management.

## Features

- Public event discovery with search, filters, pagination, and event details
- Seat-level reservations with a 10-minute hold window
- Booking checkout from active reservations
- Organizer seat-row creation and event analytics
- JWT authentication with rotating refresh tokens
- Redis-backed event caching, session storage, throttling, and BullMQ queues
- Prometheus metrics with local Prometheus and Grafana services

## Architecture

```text
Browser
  |
  v
Next.js web app :3000
  |
  v
NestJS API :4000/api  --->  PostgreSQL :5432
  |                          users, venues, events, seats,
  |                          reservations, bookings, booking items
  |
  +----------------------->  Redis :6379
                             event cache, refresh sessions,
                             rate-limit storage, BullMQ queues

Prometheus :9090  --scrapes-->  GET /api/metrics
Grafana :3001     --queries-->   Prometheus :9090
```

### Stack

| Layer | Technology |
| --- | --- |
| Web | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4 |
| Forms and validation | React Hook Form, Zod |
| API | NestJS 11, TypeScript, Passport JWT |
| Database | PostgreSQL 16, Drizzle ORM |
| Cache and sessions | Redis 8, ioredis |
| Background jobs | BullMQ |
| Rate limiting | NestJS Throttler with Redis storage |
| Metrics | Prometheus client, Prometheus, Grafana |
| Local orchestration | Docker Compose |

## Repository Structure

```text
.
├── apps/
│   ├── server/                  NestJS API
│   │   └── src/
│   │       ├── common/          Filters, interceptors, DTOs, utilities
│   │       ├── config/          Environment validation and configuration
│   │       ├── database/        Drizzle schema, connection, migrations
│   │       ├── metrics/         Prometheus metrics endpoint and collectors
│   │       ├── modules/         Auth, users, venues, events, reservations, bookings, sessions
│   │       └── redis/           Shared Redis client
│   └── web/                     Next.js client
│       └── src/
│           ├── app/             App Router pages and layouts
│           ├── components/      UI, layout, event, organizer, and account components
│           ├── lib/             API client, auth, hooks, validation, utilities
│           └── types/           Shared API types
├── monitoring/
│   └── prometheus/
│       └── prometheus.yml       Prometheus scrape configuration
├── docker-compose.yml           Local full-stack environment
└── .env.example                 Compose environment template
```

## Quick Start with Docker Compose

The repository includes a complete local stack: PostgreSQL, Redis, the API, the web app, Prometheus, and Grafana.

### Prerequisites

- Docker Engine or Docker Desktop
- Docker Compose v2

### Run

```bash
cp .env.example .env
```

Edit `.env` and replace the example secrets. The Compose services require these values:

- `POSTGRES_USER`
- `POSTGRES_PASSWORD`
- `POSTGRES_DB`
- `DATABASE_URL_DOCKER`
- `ALLOWED_ORIGINS`
- `JWT_SECRET`
- `NEXT_PUBLIC_API_BASE_URL`
- `GF_SECURITY_ADMIN_USER`
- `GF_SECURITY_ADMIN_PASSWORD`

Start the data services first, apply migrations, then start the full stack:

```bash
docker compose up -d pg redis
docker compose run --rm server npm run db:migrate
docker compose up --build
```

Open the services:

| Service | URL |
| --- | --- |
| Web | http://localhost:3000 |
| API | http://localhost:4000/api |
| Prometheus | http://localhost:9090 |
| Grafana | http://localhost:3001 |
| PostgreSQL | localhost:5432 |
| Redis | localhost:6379 |

Stop the stack:

```bash
docker compose down
```

Remove containers and local volumes:

```bash
docker compose down -v
```

The included Dockerfiles and Compose configuration run the development servers with bind mounts. They are intended for local development, not production deployment.

## Local Development

### Prerequisites

- Node.js 24 is recommended. The Docker images use Node 24.
- npm
- PostgreSQL 16
- Redis 8
- Docker is optional if PostgreSQL and Redis are installed locally.

Start PostgreSQL and Redis from the repository root:

```bash
docker compose up -d pg redis
```

### Server

```bash
cd apps/server
cp .env.example .env.local
npm install
npm run db:migrate
npm run start:dev
```

Update `apps/server/.env.local` for local processes:

- Set `DATABASE_URL` to `postgresql://<user>:<password>@localhost:5432/cachecraft`.
- Set `REDIS_HOST=localhost` and `REDIS_PORT=6379`.
- Leave `REDIS_PASSWORD` empty unless Redis authentication is enabled.
- Set `JWT_SECRET` to a value of at least 32 characters.

The API starts at `http://localhost:4000/api`.

### Web

```bash
cd apps/web
cp .env.example .env.local
npm install
npm run dev
```

The web app starts at `http://localhost:3000`.

`NEXT_PUBLIC_API_BASE_URL` is read at build time. Restart the dev server after changing it. The value must include the `/api` prefix.

### Environment File Locations

- Root `.env` is used by Docker Compose.
- `apps/server/.env.local` is used by the API in development.
- `apps/server/.env` is used by the API as the production/default fallback.
- `apps/server/.env.test` is used for tests.
- `apps/web/.env.local` is used by Next.js in development.

## Environment Variables

### Server

| Variable | Required | Description |
| --- | --- | --- |
| `NODE_ENV` | No | `development`, `test`, or `production`. Defaults to `development`. |
| `PORT` | No | API port. Defaults to `4000`. |
| `DATABASE_URL` | Yes | PostgreSQL connection URL. Must start with `postgresql://`. |
| `ALLOWED_ORIGINS` | Yes | Comma-separated list of allowed browser origins. |
| `JWT_SECRET` | Yes | JWT signing secret. Minimum 32 characters. |
| `JWT_ACCESS_TOKEN_EXPIRES_IN` | No | Access token lifetime. Defaults to `15m`. |
| `REDIS_HOST` | No | Redis host. Defaults to `redis`. |
| `REDIS_PORT` | No | Redis port. Defaults to `6379`. |
| `REDIS_PASSWORD` | No | Redis password. Omit when Redis authentication is disabled. |

Refresh tokens expire after 7 days. This value is currently configured in `apps/server/src/config/configuration.ts`.

### Web

| Variable | Required | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | Yes | API base URL including `/api`. Example: `http://localhost:4000/api`. |

### Docker Compose

| Variable | Required | Description |
| --- | --- | --- |
| `POSTGRES_USER` | Yes | PostgreSQL user. |
| `POSTGRES_PASSWORD` | Yes | PostgreSQL password. |
| `POSTGRES_DB` | Yes | PostgreSQL database name. |
| `DATABASE_URL_DOCKER` | Yes | PostgreSQL URL used by the API container. Uses the Compose host `pg`. |
| `ALLOWED_ORIGINS` | Yes | Comma-separated browser origins. |
| `JWT_SECRET` | Yes | JWT signing secret. Minimum 32 characters. |
| `NEXT_PUBLIC_API_BASE_URL` | Yes | API URL used by the web container. |
| `GF_SECURITY_ADMIN_USER` | Yes | Grafana administrator username. |
| `GF_SECURITY_ADMIN_PASSWORD` | Yes | Grafana administrator password. |

## API Overview

All API routes are prefixed with `/api`.

Successful JSON responses use this envelope:

```json
{
  "success": true,
  "data": {}
}
```

Errors use this shape:

```json
{
  "success": false,
  "statusCode": 400,
  "message": "Validation failed.",
  "errors": [],
  "timestamp": "2026-01-01T00:00:00.000Z",
  "path": "/api/example"
}
```

Authenticated routes expect an `Authorization: Bearer <accessToken>` header. Paginated endpoints return `items` and a `pagination` object with `page`, `limit`, `totalItems`, `totalPages`, `hasNextPage`, and `hasPreviousPage`.

### Auth

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Register a customer or organizer. |
| `POST` | `/api/auth/login` | Public | Sign in and receive access and refresh tokens. |
| `POST` | `/api/auth/refresh` | Public | Rotate a refresh token and issue a new token pair. |
| `POST` | `/api/auth/logout` | Authenticated | Revoke the supplied refresh session. |
| `POST` | `/api/auth/logout-all` | Authenticated | Revoke all refresh sessions for the current user. |

### Users

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/users/me` | Authenticated | Get the current user. |
| `PATCH` | `/api/users/me` | Authenticated | Update the current user's profile. |

### Venues

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/venues?query=<text>&page=<n>&limit=<n>` | Organizer | Search venues with pagination. |
| `POST` | `/api/venues` | Organizer | Create a venue. |

### Events

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/events` | Public | List events with filters and pagination. |
| `GET` | `/api/events/:eventId` | Public | Get an event by ID. |
| `POST` | `/api/events` | Organizer | Create a draft event. |
| `PATCH` | `/api/events/:eventId` | Organizer | Update an event owned by the organizer. |
| `DELETE` | `/api/events/:eventId` | Organizer | Delete an event owned by the organizer. |
| `POST` | `/api/events/:eventId/publish` | Organizer | Publish a draft event. |
| `POST` | `/api/events/:eventId/unpublish` | Organizer | Return a published event to draft. |
| `POST` | `/api/events/:eventId/cancel` | Organizer | Cancel an event. |
| `GET` | `/api/events/:eventId/seats` | Authenticated | List event seats and availability. |
| `POST` | `/api/events/:eventId/seats` | Organizer | Add seat rows to an event. |

`GET /api/events` supports `page`, `limit`, `title`, `description`, `startsAfter`, `endsBefore`, `status`, `venueId`, and `organizerId`.

### Reservations

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/events/:eventId/reservations` | Authenticated | Reserve a seat for 10 minutes. |
| `GET` | `/api/reservations/me` | Authenticated | List the current user's active reservations. |
| `GET` | `/api/reservations/:reservationId` | Authenticated | Get one reservation owned by the user. |
| `DELETE` | `/api/reservations/:reservationId` | Authenticated | Release a reservation. |

### Bookings

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/events/:eventId/bookings` | Authenticated | Create a booking from active seat reservations. |
| `GET` | `/api/bookings` | Authenticated | List the current user's bookings. |
| `GET` | `/api/bookings/:bookingId` | Authenticated | Get one booking owned by the user. |
| `POST` | `/api/bookings/:bookingId/cancel` | Authenticated | Cancel a pending or confirmed booking. |
| `PATCH` | `/api/bookings/:bookingId/confirm` | Organizer | Confirm a pending booking for an owned event. |

### Operations

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/metrics` | Public | Prometheus text metrics. Not wrapped in the JSON envelope. |

## Core Flows

### Authentication and Sessions

- Access tokens are short-lived JWTs. The default lifetime is 15 minutes.
- Refresh tokens are random secrets stored as hashes in Redis under per-user session records.
- Refresh tokens rotate on every successful refresh request.
- The web client stores the access and refresh tokens in `localStorage`.
- Authenticated API requests retry once after a `401` by refreshing the access token.
- If refresh fails, the web client clears tokens and emits a session-expired event.
- Logout revokes the current refresh session. Logout-all revokes all refresh sessions.
- Existing access tokens remain valid until they expire after logout. Refresh tokens are revoked immediately.

### Reservations and Bookings

- Reserving a seat creates a 10-minute hold. A database uniqueness constraint prevents two active holds on the same seat.
- A BullMQ job deletes expired reservations.
- Booking creation requires active reservations owned by the same user for every requested seat.
- Booking items snapshot seat prices at checkout time.
- Bookings start as `PENDING` and can be cancelled by the customer or confirmed by the event organizer.
- Event statuses are refreshed every 3 minutes by a scheduled BullMQ job.

### Caching

- Event detail responses are cached in Redis for 5 minutes.
- Event list responses are cached in Redis for 2 minutes.
- Event mutations invalidate the detail key and all event list keys.
- Cache failures fall back to PostgreSQL and are logged without failing the request.
- Cache hits, misses, and errors are exposed as Prometheus counters.

### Rate Limiting

- Global limit: 100 requests per minute per client.
- Registration: 3 requests per minute.
- Login: 5 requests per minute.
- Refresh: 10 requests per minute.
- Rate-limit counters are stored in Redis.

## Database

The Drizzle schema lives in `apps/server/src/database/schema.ts`. Migrations live in `apps/server/src/database/migrations`.

Core tables:

- `users`
- `venues`
- `events`
- `event_seats`
- `reservations`
- `bookings`
- `booking_items`

Role and status values:

- User roles: `CUSTOMER`, `ORGANIZER`
- Event statuses: `DRAFT`, `PUBLISHED`, `ONGOING`, `COMPLETED`, `CANCELLED`
- Booking statuses: `PENDING`, `CONFIRMED`, `CANCELLED`, `EXPIRED`

Run database commands from `apps/server`:

| Command | Description |
| --- | --- |
| `npm run db:generate` | Generate a migration from schema changes. |
| `npm run db:migrate` | Apply pending migrations. |
| `npm run db:push` | Push the current schema directly to the database for rapid development. |
| `npm run db:pull` | Pull the current database schema. |

Use `db:migrate` for reproducible environments. Use `db:push` only for quick local iteration.

## Scripts

### Server

Run from `apps/server`.

| Command | Description |
| --- | --- |
| `npm run start` | Start the NestJS application. |
| `npm run start:dev` | Start with watch mode. |
| `npm run build` | Build the production output. |
| `npm run start:prod` | Run the built application. |
| `npm run lint` | Run ESLint with automatic fixes. |
| `npm test` | Run unit tests. |
| `npm run test:watch` | Run tests in watch mode. |
| `npm run test:cov` | Run tests with coverage. |
| `npm run test:e2e` | Run end-to-end tests. |

### Web

Run from `apps/web`.

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server. |
| `npm run build` | Build the production app and type-check it. |
| `npm start` | Serve the production build. |
| `npm run lint` | Run ESLint. |
| `npx tsc --noEmit` | Run a standalone TypeScript check. |

## Monitoring

Prometheus scrapes the API every 15 seconds from `server:4000/api/metrics` using `monitoring/prometheus/prometheus.yml`.

The metrics endpoint exposes:

- Node.js process metrics from the Prometheus client defaults
- Event cache hit, miss, and error counters
- Redis memory usage
- Redis connected clients
- Redis uptime
- Redis key count
- Redis ping latency
- Recent Redis slowlog entry count and maximum duration

To use Grafana:

1. Open http://localhost:3001.
2. Sign in with the `GF_SECURITY_ADMIN_USER` and `GF_SECURITY_ADMIN_PASSWORD` values from `.env`.
3. Add a Prometheus data source with URL `http://prometheus:9090`.
4. Create or import dashboards using the exposed metrics.

No Grafana dashboards are provisioned automatically.

## Production Notes

Before deploying:

- Build both applications and run production servers instead of the development Dockerfiles.
- Set `NODE_ENV=production`.
- Use strong, unique values for `JWT_SECRET`, PostgreSQL credentials, Redis credentials, and Grafana credentials.
- Terminate TLS at a reverse proxy and configure `ALLOWED_ORIGINS` for the public web origin.
- Use managed PostgreSQL and Redis services where possible.
- Run database migrations as part of the deployment process.
- Protect the metrics endpoint at the network or proxy layer if metrics should not be public.

## Current Scope and Limitations

- There is no payment provider integration. New bookings remain `PENDING` until an organizer confirms them.
- Logout-all revokes refresh sessions, but already-issued access tokens remain valid until their expiration.
- Event imagery, password reset, and email notifications are not implemented.
- Grafana dashboards are not provisioned; only the metrics endpoint and data source configuration are included.
- The Docker Compose stack is intended for local development.

## Troubleshooting

### The API exits during startup with an environment validation error

Check `apps/server/.env.local`:

- `DATABASE_URL` must start with `postgresql://`.
- `JWT_SECRET` must be at least 32 characters.
- `ALLOWED_ORIGINS` and `PORT` must be present and valid.
- `REDIS_HOST` and `REDIS_PORT` must point to a running Redis instance.

### The web app says the API is not configured

Set `NEXT_PUBLIC_API_BASE_URL` in `apps/web/.env.local`, include the `/api` suffix, and restart the dev server.

### The API cannot connect to PostgreSQL or Redis

Verify the containers are running:

```bash
docker compose ps
```

For local processes, use `localhost` as the database and Redis host. Inside Docker Compose, use the service names `pg` and `redis`.

### Relations or tables do not exist

Apply the database migrations:

```bash
cd apps/server
npm run db:migrate
```

### Browser requests fail with CORS errors

Add the web origin to `ALLOWED_ORIGINS` and restart the API. Multiple origins can be separated with commas.

### Requests return HTTP 429

The Redis-backed rate limiter is active. Wait for the current window to reset or adjust the limits in `apps/server/src/app.module.ts` and `apps/server/src/modules/auth/auth.controller.ts`.
