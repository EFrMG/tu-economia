<div align="center">

# Tu Economía

Economic monitoring platform for Argentina.

[![License: PolyForm Noncommercial 1.0.0](https://img.shields.io/badge/License-PolyForm%20Noncommercial%201.0.0-blue)](LICENSE)

<img src="app/assets/OG-image.png" alt="Tu Economía OG image" width="980">

</div>
<br>

**Tu Economía** is a minimalist interface for following Argentina's exchange rates and economic indicators, for freelancers, remote workers and savers who want to protect their purchasing power and decide on their own, without the noise.

## 1. Argentine Economic Context

In Argentina the dollar is a unit of account as much as a currency, and the figures that matter are spread across many sources. Tu Economía gathers them in one place.

## 2. Tech Stack and Development

### 2.1 Libraries and Tooling

- **Routing:** React Router v8 (SSR).
- **State Management:** Prefer URL state and Router loaders.
- **Hosting:** Cloudflare Workers, with static assets served by the same deployment.
- **Accounts and storage:** Better Auth and Cloudflare D1, email through Resend, and subscriptions through Mercado Pago.
- **Validation:** Zod, at the API boundary.
- **Styling:** Tailwind CSS v4, with the system described in [DESIGN.md](DESIGN.md).
- **Fonts:** self-hosted variable Geist, Inter and JetBrains Mono from Fontsource 5.3.0.
- **UI libraries:** react-icons, Recharts, motion, Lenis.
- **Tests:** Vitest.

#### 2.1.1 Data Sources

Exchange rates, indicators, activity data, company filings, equity quotations, lender rates, news, Boletín Oficial notices and product prices come from public APIs, feeds and archives. Each source, its cache and its fallback are listed in [docs/market-data.md](docs/market-data.md), [docs/transparency-rates.md](docs/transparency-rates.md), [docs/rem-expectations.md](docs/rem-expectations.md), [docs/rss-sources.md](docs/rss-sources.md), [docs/boletin-oficial.md](docs/boletin-oficial.md) and [docs/product-price-feed.md](docs/product-price-feed.md).

##### 2.1.1.1 Search Entities

The top-bar search indexes the five exchange-rate cards, the Acciones and Tasas panels, and every indicator card, table, chart view and calculator. A result opens its page at the matching element, which scrolls into view, takes focus when it can and highlights its border (see "Anchor highlight" in [DESIGN.md](DESIGN.md)). Single tickers, companies and lenders are not indexed. A record belongs in the index only when its destination can reveal the selected item, so search never returns a dead entry.

The shared model is `app/lib/search-entities.ts`; each page's records are in its own `app/lib/*-search.ts` module.

### 2.2 Code Quality Standards

- TypeScript runs in strict mode.
- The UI is in Spanish; code and documentation are in English.
- Contributor rules are in [AGENTS.md](AGENTS.md): the codebase layout (components by responsibility, page shells, client-safe and server-only modules), routing and data loading, page metadata through `pageMeta`, styling with the Tailwind tokens and utilities, and the verification steps.

### 2.3 Build

Vite serves as the build tool and development server.

The Cloudflare Vite plugin runs server code in the Workers runtime during development and preview.

The project is pnpm-managed. mise provisions the toolchain: `mise.toml` pins pnpm (the same version as `packageManager` in `package.json`) and Python, and `.node-version` pins Node.js, which Cloudflare's build and mise both read. Commands below assume mise is activated in your shell (`mise activate`); otherwise prefix them with `mise exec --`. `mise tasks` lists the shortcuts for the Wrangler and Precios commands.

1. Clone the repository.
2. Provision Node.js, Python and pnpm: `mise install`.
3. Install dependencies: `pnpm install --frozen-lockfile`.
4. Local D1 (Miniflare) starts empty; see [docs/cloud-finance-setup.md](docs/cloud-finance-setup.md).
5. Start the development server: `pnpm dev`. It runs without remote bindings, so the Boletín Oficial digest cannot summarize; `CLOUDFLARE_REMOTE_BINDINGS=true pnpm dev` connects Workers AI, with `wrangler login` (or `CLOUDFLARE_API_TOKEN`).

> For a local production preview, run `pnpm build` followed by `pnpm preview`.

> To validate the Worker bundle and assets without publishing, run `pnpm exec wrangler deploy --dry-run` after building.

Before committing, run `pnpm test`. It groups formatting, lint, the TypeScript and Python type checks, unit tests, the Python script tests, and the build in one command.

#### 2.3.1 Configuration

Build variables, runtime variables, secrets and flags are documented in [docs/cloudflare-deployment.md](docs/cloudflare-deployment.md) and [docs/cloud-finance-setup.md](docs/cloud-finance-setup.md).

#### 2.3.2 Dev Preview Params

Production builds ignore these.

| Parameter              | Where                                                                                                                                                                                                                                                               | Effect                            |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `?preview=unavailable` | `/dashboard`, `/dolar`, `/precios`, `/tasas`, `/actividad`, `/noticias`, `/acciones` (also `?panel=empresas&empresa=YPF`, `?panel=calculadora` for the manual-rate state, and `?panel=acciones` with BYMA on), `/mi-economia` (inflation and prices), `/api-status` | Simulates unavailable data states |
| `?preview=sent`        | `/mi-economia?tab=usuario`                                                                                                                                                                                                                                          | Shows the "link sent" message     |
| `?preview=error`       | `/mi-economia?tab=usuario`                                                                                                                                                                                                                                          | Shows the retry/error notice      |

To review the route-level error screens, open a path that does not exist (404) or trigger a server error in development (500).

### 2.4 Routes

Every route, page or endpoint, is declared in `app/routes.ts`.

| Route                | Description                                                                                                                                                                                                                                              |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                  | Home: an overview of every section                                                                                                                                                                                                                       |
| `/dashboard`         | Resumen: the blue rate and the quick converter, key figures linking to their pages (inflation, CBT, real wages, country risk), the news preview and, with `BOLETIN_DIGEST_ENABLED`, the Boletín Oficial card                                             |
| `/dolar`             | Exchange rates, quotes and Blue–Oficial gap over time (`?view=quotes\|gap`, `?period=`), retail and wholesale dollar, reserves, country risk and the wholesale dollar in UVA (`?uvaYears=`)                                                              |
| `/precios`           | Precios e ingresos: monthly, yearly and expected inflation, REM expectations against observed inflation (`?remYears=`) and month by month (`?view=monthly`), INDEC's canasta básica, poverty, wages and IPC by division and region, and purchasing power |
| `/actividad`         | EMAE activity, the EPH labour market (`?labourView=empleo\|formalidad`, `?labourYears=`), monetary base and private M2                                                                                                                                   |
| `/acciones`          | Argentine companies listed in the US (SEC EDGAR), a CEDEAR theoretical-price calculator and, while `EQUITIES_BYMA_ENABLED` is on, delayed BYMA quotations; panels and parameters in [docs/market-data.md](docs/market-data.md)                           |
| `/tasas`             | Tasas y ahorro: reference rates and adjustment units, personal loans, UVA mortgages and credit cards per lender from the BCRA Régimen de Transparencia ([docs/transparency-rates.md](docs/transparency-rates.md)), deposit-vs-inflation comparison       |
| `/noticias`          | Aggregate of economic news; with `BOLETIN_DIGEST_ENABLED`, a second panel (`?panel=boletin`) of automatic summaries of the Boletín Oficial ([docs/boletin-oficial.md](docs/boletin-oficial.md))                                                          |
| `/mi-economia`       | Personal salary, budget and price tracker                                                                                                                                                                                                                |
| `/api-status`        | Health and cache status of every upstream data source                                                                                                                                                                                                    |
| `/docs`              | Sources, calculations, update frequency and limits of the data shown                                                                                                                                                                                     |
| `/privacy`, `/terms` | Privacy policy and service terms                                                                                                                                                                                                                         |

#### 2.4.1 Mi economía

_Mi economía_ is a cloud-synced salary and savings tracker: monthly income and budgets per category, manually recorded expenses (never presented as a bank balance), upcoming expenses and savings goals, salary purchasing power across months, and reference prices of everyday products near the user's city. Its tabs, data and calculations are in [docs/personal-finance.md](docs/personal-finance.md), and access, storage and retention in [docs/cloud-finance-setup.md](docs/cloud-finance-setup.md).

### 2.5 Further Documentation

[docs/README.md](docs/README.md) indexes the feature and operations guides.

## 3. Security and Legal Considerations

### 3.1 Disclaimer

All financial data is for informational purposes only. This platform is **not a financial advisor**; consult a professional before making significant investment decisions.

### 3.2 License and Contributing

The source is published under the [PolyForm Noncommercial License 1.0.0](LICENSE): free to use for noncommercial purposes. It is source-available, not open source.

Contributions are welcome under the [Individual Contributor License Agreement](CLA.md); [CONTRIBUTING.md](CONTRIBUTING.md) explains what it means and how to accept it.

## 4. Not Built (yet)

- Stock prices on the dashboard;
- More cryptocurrency rates beyond the USDT quotation;
- Secondary market alerts;
- Savings-scenario tools for longer-term financial planning.
