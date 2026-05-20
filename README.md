# Brunswick AI Platform

Internal AI knowledge assistant for Brunswick Group — 27 global offices.
Powered by **Anthropic Claude** (claude-sonnet-4-20250514), Docker, and optionally Azure AI Search + Cosmos DB.

---

## What this platform does

Brunswick staff can:
1. **Upload documents** — PDFs, text files, client briefs
2. **Ask questions** — Claude answers using only your uploaded documents
3. **Filter by office** — London, New York, Dubai, Singapore, etc.
4. **Full audit trail** — every question logged for ISO compliance

---

## Prerequisites

| Tool | Required | Download |
|---|---|---|
| Docker Desktop | YES | docker.com/products/docker-desktop |
| Anthropic API key | YES | console.anthropic.com |
| Azure account | NO | Optional (for AI Search + Cosmos) |

---

## Quick start (5 minutes)

### Step 1 — Create your .env file

```bash
cd brunswick-ai-platform
cp .env.example .env
```

Open `.env` and set your Anthropic key:
```
ANTHROPIC_API_KEY=sk-ant-your-key-here
```
Leave everything else blank — the app works without Azure services.

### Step 2 — Start all services

```bash
docker-compose up --build
```

First run takes ~3 minutes to build images. After that it starts in seconds.

### Step 3 — Open the platform

```
http://localhost
```

### Step 4 — Try it out

1. Click **Upload Documents** → paste any text → click Index
2. Click **AI Assistant** → ask a question about it
3. Click **System Status** → see all services are green

---

## Architecture

```
Browser (React)
    ↓  http://localhost
AI Gateway  :3000   ← entry point, rate limiting, routing
    ├── RAG Service      :3001   ← Claude AI + document search
    ├── Chat Service     :3002   ← history (in-memory or Cosmos DB)
    └── Doc Intelligence :3003   ← PDF/text parsing → indexing
```

---

## Cost with Anthropic API

| Usage | Approx cost |
|---|---|
| 1 question | ~£0.002 |
| 100 questions | ~£0.20 |
| Full demo session | ~£0.50 |

A £5 key gives ~2,500 questions — plenty for a prototype.

---

## Project structure

```
brunswick-ai-platform/
├── .env.example                    ← copy to .env, add your key
├── docker-compose.yml              ← starts all 5 services
├── services/
│   ├── ai-gateway/                 ← routing + rate limiting
│   ├── rag-service/                ← Claude AI + search (core)
│   ├── chat-service/               ← history storage
│   └── doc-intelligence/           ← document parsing
├── frontend/                       ← React web portal
├── infra/                          ← Bicep (for AKS deployment)
├── helm/                           ← Helm charts (for Kubernetes)
└── .github/workflows/              ← GitHub Actions CI/CD
```

---

## Add Azure services (optional upgrades)

### Add Azure AI Search (better document search)

```bash
# Create search service
az search service create \
  --name my-brunswick-search \
  --resource-group my-rg \
  --location uksouth \
  --sku standard

# Get key
az search admin-key show --service-name my-brunswick-search -g my-rg --query primaryKey

# Add to .env
SEARCH_ENDPOINT=https://my-brunswick-search.search.windows.net
SEARCH_API_KEY=your-key-here
```

### Add Cosmos DB (persistent chat history)

```bash
# Create Cosmos DB
az cosmosdb create \
  --name my-brunswick-cosmos \
  --resource-group my-rg \
  --capabilities EnableServerless

# Get credentials and add to .env
COSMOS_ENDPOINT=https://my-brunswick-cosmos.documents.azure.com:443/
COSMOS_KEY=your-key-here
```

---

## Deploy to Azure AKS (production)

```bash
# 1. Deploy infrastructure
az group create --name brunswick-ai-prod --location uksouth
az deployment group create \
  --resource-group brunswick-ai-prod \
  --template-file infra/main.bicep

# 2. Get AKS credentials
az aks get-credentials --resource-group brunswick-ai-prod --name brunswick-aks-prod

# 3. Create secrets
kubectl create secret generic brunswick-secrets \
  --from-literal=anthropic-api-key=sk-ant-YOUR-KEY

# 4. Build and push images
ACR=$(az acr list -g brunswick-ai-prod --query '[0].name' -o tsv)
for svc in ai-gateway rag-service chat-service doc-intelligence frontend; do
  az acr build --registry $ACR --image ${svc}:latest services/${svc}/
done

# 5. Deploy with Helm
for svc in ai-gateway rag-service chat-service doc-intelligence frontend; do
  helm upgrade --install $svc helm/$svc --wait
done
```

---

## Troubleshooting

**Services won't start:**
```bash
docker-compose logs rag-service
docker-compose logs ai-gateway
```

**401 error from Claude:**
Check `ANTHROPIC_API_KEY` in your `.env` file — must start with `sk-ant-`

**Frontend shows connection error:**
Make sure `docker-compose up` is fully started (wait for all 4 services to show "running")

**Reset and start fresh:**
```bash
docker-compose down -v
docker-compose up --build
```

---

## GitHub Actions CI/CD

Add these secrets to your GitHub repo (Settings → Secrets):

```
AZURE_CLIENT_ID
AZURE_TENANT_ID
AZURE_SUBSCRIPTION_ID
```

Two pipelines run automatically:
- `deploy-infra.yml` — deploys Bicep on changes to `infra/`
- `deploy-services.yml` — builds Docker, pushes to ACR, deploys via Helm on code changes
