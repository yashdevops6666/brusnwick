param searchName string
param location string

resource search 'Microsoft.Search/searchServices@2024-03-01-preview' = {
  name: searchName
  location: location
  sku: { name: 'standard' }
  properties: {
    replicaCount: 2
    partitionCount: 1
    publicNetworkAccess: 'enabled'
    semanticSearch: 'standard'
  }
}

output searchId string = search.id
output searchEndpoint string = 'https://${searchName}.search.windows.net'
