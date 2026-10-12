# TradePilot

A personal F&O trading journal and analytics workspace built with the MERN stack.

## Features (In Progress)

- **Trade Journal** — Import broker reports, match executions, track P&L
- **Analytics** — Strategy-wise performance, behavioral patterns, drawdown analysis  
- **AI Assistant** — Natural-language queries over your verified trade data

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | React, Tailwind CSS, Recharts |
| Backend | Node.js, Express |
| Database | MongoDB (Mongoose) |
| AI | LLM tool-calling over deterministic queries |

## Getting Started

### Prerequisites

- Node.js >= 20
- MongoDB (local or Atlas)

### Setup

```bash
# Clone
git clone https://github.com/Ankit-creator7/tradepilot.git
cd tradepilot

# Server
cd server
npm install
cp ../.env.example .env    # Edit with your values
npm run dev

# Client (new terminal)
cd client
npm install
npm run dev
```

### Verify

- Client: http://localhost:5173
- Health check: http://localhost:5000/api/health

## Project Structure

```
tradepilot/
├── client/          # React + Tailwind frontend
├── server/          # Express API
│   └── src/
│       ├── config/       # Environment config
│       ├── controllers/  # Route handlers  
│       ├── middleware/   # Error handling, auth
│       ├── models/       # Mongoose schemas
│       ├── routes/       # API routes
│       └── services/     # Business logic
├── docs/            # Project documentation
└── sample-data/     # Synthetic test data
```

## License

MIT
