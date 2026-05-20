#!/bin/bash
# Brunswick AI Platform — Azure Bootstrap Script
# Run this ONCE to create all Azure resources needed for the .env file
# Usage: chmod +x scripts/setup-azure.sh && ./scripts/setup-azure.sh

set -e

echo "================================================"
echo "  Brunswick AI Platform — Azure Setup"
echo "================================================"

# ── Config ──────────────────────────────────────────
RESOURCE_GROUP="brunswick-ai-dev"
LOCATION="uksouth"
PREFIX="brunswick$(date +%s | tail -c 6)"  # unique suffix

echo ""
echo "This script will create the following in Azure:"
echo "  - Resource Group: $RESOURCE_GROUP"
echo "  - Azure OpenAI (GPT-4o + text-embedding-3-large)"
echo "  - Azure AI Search"
echo "  - Azure Cosmos DB (Serverless)"
echo ""
read -p "Press Enter to continue or Ctrl+C to cancel..."

# ── Login ─────────────────────────────────────────
echo ""
echo "Step 1: Azure login..."
az account show &>/dev/null || az login
SUBSCRIPTION=$(az account show --query id -o tsv)
echo "Using subscription: $SUBSCRIPTION"

# ── Resource Group ────────────────────────────────
echo ""
echo "Step 2: Creating resource group..."
az group create --name $RESOURCE_GROUP --location $LOCATION --output none
echo "  ✓ Resource group: $RESOURCE_GROUP"

# ── Azure OpenAI ──────────────────────────────────
echo ""
echo "Step 3: Creating Azure OpenAI..."
OPENAI_NAME="${PREFIX}-openai"
az cognitiveservices account create \
  --name $OPENAI_NAME \
  --resource-group $RESOURCE_GROUP \
  --location eastus \
  --kind OpenAI \
  --sku S0 \
  --output none 2>/dev/null || echo "  (OpenAI account may already exist)"

echo "  Deploying GPT-4o..."
az cognitiveservices account deployment create \
  --name $OPENAI_NAME \
  --resource-group $RESOURCE_GROUP \
  --deployment-name gpt-4o \
  --model-name gpt-4o \
  --model-version "2024-11-20" \
  --model-format OpenAI \
  --sku-capacity 10 \
  --sku-name GlobalStandard \
  --output none 2>/dev/null || echo "  (GPT-4o deployment may already exist)"

echo "  Deploying text-embedding-3-large..."
az cognitiveservices account deployment create \
  --name $OPENAI_NAME \
  --resource-group $RESOURCE_GROUP \
  --deployment-name text-embedding-3-large \
  --model-name text-embedding-3-large \
  --model-version "1" \
  --model-format OpenAI \
  --sku-capacity 10 \
  --sku-name GlobalStandard \
  --output none 2>/dev/null || echo "  (Embedding deployment may already exist)"

OPENAI_ENDPOINT=$(az cognitiveservices account show -n $OPENAI_NAME -g $RESOURCE_GROUP --query properties.endpoint -o tsv)
OPENAI_KEY=$(az cognitiveservices account keys list -n $OPENAI_NAME -g $RESOURCE_GROUP --query key1 -o tsv)
echo "  ✓ OpenAI endpoint: $OPENAI_ENDPOINT"

# ── Azure AI Search ───────────────────────────────
echo ""
echo "Step 4: Creating Azure AI Search..."
SEARCH_NAME="${PREFIX}-search"
az search service create \
  --name $SEARCH_NAME \
  --resource-group $RESOURCE_GROUP \
  --location $LOCATION \
  --sku standard \
  --output none 2>/dev/null || echo "  (Search service may already exist)"

SEARCH_ENDPOINT="https://${SEARCH_NAME}.search.windows.net"
SEARCH_KEY=$(az search admin-key show -service-name $SEARCH_NAME -g $RESOURCE_GROUP --query primaryKey -o tsv)
echo "  ✓ Search endpoint: $SEARCH_ENDPOINT"

# ── Cosmos DB ─────────────────────────────────────
echo ""
echo "Step 5: Creating Cosmos DB..."
COSMOS_NAME="${PREFIX}-cosmos"
az cosmosdb create \
  --name $COSMOS_NAME \
  --resource-group $RESOURCE_GROUP \
  --locations regionName=$LOCATION \
  --capabilities EnableServerless \
  --output none 2>/dev/null || echo "  (Cosmos DB may already exist)"

COSMOS_ENDPOINT=$(az cosmosdb show -n $COSMOS_NAME -g $RESOURCE_GROUP --query documentEndpoint -o tsv)
COSMOS_KEY=$(az cosmosdb keys list -n $COSMOS_NAME -g $RESOURCE_GROUP --query primaryMasterKey -o tsv)
echo "  ✓ Cosmos endpoint: $COSMOS_ENDPOINT"

# ── Create AI Search Index ─────────────────────────
echo ""
echo "Step 6: Creating AI Search index..."
curl -s -X PUT \
  "${SEARCH_ENDPOINT}/indexes/brunswick-docs?api-version=2024-03-01-preview" \
  -H "Content-Type: application/json" \
  -H "api-key: ${SEARCH_KEY}" \
  -d '{
    "name": "brunswick-docs",
    "fields": [
      {"name": "id", "type": "Edm.String", "key": true, "filterable": true},
      {"name": "title", "type": "Edm.String", "searchable": true},
      {"name": "content", "type": "Edm.String", "searchable": true},
      {"name": "office", "type": "Edm.String", "filterable": true, "facetable": true},
      {"name": "documentType", "type": "Edm.String", "filterable": true},
      {"name": "indexedAt", "type": "Edm.String"},
      {"name": "contentVector", "type": "Collection(Edm.Single)", "searchable": true,
       "vectorSearchDimensions": 3072, "vectorSearchProfileName": "my-vector-profile"}
    ],
    "vectorSearch": {
      "algorithms": [{"name": "my-hnsw", "kind": "hnsw"}],
      "profiles": [{"name": "my-vector-profile", "algorithm": "my-hnsw"}]
    },
    "semantic": {
      "configurations": [{
        "name": "my-semantic-config",
        "prioritizedFields": {
          "contentFields": [{"fieldName": "content"}],
          "titleField": {"fieldName": "title"}
        }
      }]
    }
  }' > /dev/null
echo "  ✓ Search index 'brunswick-docs' created"

# ── Write .env ────────────────────────────────────
echo ""
echo "Step 7: Writing .env file..."
cat > .env << ENVEOF
# Generated by setup-azure.sh on $(date)
# Azure OpenAI
OPENAI_ENDPOINT=${OPENAI_ENDPOINT}
OPENAI_API_KEY=${OPENAI_KEY}
OPENAI_DEPLOYMENT=gpt-4o
EMBEDDING_DEPLOYMENT=text-embedding-3-large

# Azure AI Search
SEARCH_ENDPOINT=${SEARCH_ENDPOINT}
SEARCH_API_KEY=${SEARCH_KEY}
SEARCH_INDEX=brunswick-docs

# Azure Cosmos DB
COSMOS_ENDPOINT=${COSMOS_ENDPOINT}
COSMOS_KEY=${COSMOS_KEY}

# Form Recognizer (optional — leave blank to skip)
FORM_RECOGNIZER_ENDPOINT=
FORM_RECOGNIZER_KEY=
ENVEOF

echo "  ✓ .env file written"

# ── Done ──────────────────────────────────────────
echo ""
echo "================================================"
echo "  Setup complete!"
echo "================================================"
echo ""
echo "Next steps:"
echo "  1. docker-compose up --build"
echo "  2. Open http://localhost"
echo "  3. Upload a document in the 'Upload Documents' tab"
echo "  4. Ask questions in the 'AI Assistant' tab"
echo ""
echo "Resource Group: $RESOURCE_GROUP (in Azure portal)"
echo ""
