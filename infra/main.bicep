param location string = 'uksouth'
param environment string = 'prod'
param prefix string = 'brunswick'

var aksName = '${prefix}-aks-${environment}'
var acrName = '${prefix}acr${environment}'
var openAiName = '${prefix}-openai-${environment}'
var searchName = '${prefix}-search-${environment}'
var cosmosName = '${prefix}-cosmos-${environment}'
var kvName = '${prefix}-kv-${environment}'
var logName = '${prefix}-logs-${environment}'
var redisCacheName = '${prefix}-redis-${environment}'

module acr 'modules/acr.bicep' = {
  name: 'acr'
  params: { acrName: acrName, location: location }
}

module aks 'modules/aks.bicep' = {
  name: 'aks'
  params: {
    clusterName: aksName
    location: location
    acrId: acr.outputs.acrId
    nodeCount: 3
    vmSize: 'Standard_D4s_v3'
    logWorkspaceId: monitor.outputs.workspaceId
  }
}

module openai 'modules/openai.bicep' = {
  name: 'openai'
  params: { accountName: openAiName, location: location }
}

module aisearch 'modules/aisearch.bicep' = {
  name: 'aisearch'
  params: { searchName: searchName, location: location }
}

module cosmos 'modules/cosmosdb.bicep' = {
  name: 'cosmos'
  params: { accountName: cosmosName, location: location }
}

module redis 'modules/redis.bicep' = {
  name: 'redis'
  params: { cacheName: redisCacheName, location: location }
}

module monitor 'modules/monitor.bicep' = {
  name: 'monitor'
  params: { workspaceName: logName, location: location }
}

module keyvault 'modules/keyvault.bicep' = {
  name: 'keyvault'
  params: {
    vaultName: kvName
    location: location
    aksObjectId: aks.outputs.kubeletObjectId
  }
}

output aksName string = aks.outputs.aksName
output acrLoginServer string = acr.outputs.acrLoginServer
output openAiEndpoint string = openai.outputs.endpoint
output searchEndpoint string = aisearch.outputs.searchEndpoint
output cosmosEndpoint string = cosmos.outputs.endpoint
output kvUri string = keyvault.outputs.kvUri
