// ── ACR ──────────────────────────────────────────────
// Save as: infra/modules/acr.bicep
param acrName string
param location string

resource acr 'Microsoft.ContainerRegistry/registries@2023-07-01' = {
  name: acrName
  location: location
  sku: { name: 'Standard' }
  properties: { adminUserEnabled: false }
}

output acrId string = acr.id
output acrLoginServer string = acr.properties.loginServer
