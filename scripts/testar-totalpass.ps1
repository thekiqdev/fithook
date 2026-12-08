$ErrorActionPreference = 'Stop'
$partnerKey = Read-Host 'Partner_api_key do fithook (use a chave renovada)' -AsSecureString
$placeKey = Read-Host 'Place_api_key da unidade de teste' -AsSecureString
try {
    if ($partnerKey.Length -eq 0 -or $placeKey.Length -eq 0) {
        Write-Host 'Preencha as duas chaves para testar.'
        return
    }
    $body = @{
        partner_api_key = ([Net.NetworkCredential]::new('', $partnerKey)).Password.Trim()
        place_api_key = ([Net.NetworkCredential]::new('', $placeKey)).Password.Trim()
    } | ConvertTo-Json -Compress
    $response = Invoke-WebRequest -UseBasicParsing -Method Post -ContentType 'application/json' -Body $body -Uri 'https://gym-service-api.totalpass.com/partner/auth' -MaximumRedirection 0 -TimeoutSec 15 -Verbose:$false -Debug:$false
    $data = $response.Content | ConvertFrom-Json
    if ($response.StatusCode -eq 201 -and $data.token -is [string] -and $data.token.Trim()) {
        Write-Host 'Unidade de teste autenticada pela TotalPass (HTTP 201).'
    } else {
        Write-Host 'Resposta inesperada. A autenticacao ainda precisa ser conferida.'
    }
} catch {
    $status = $_.Exception.Response.StatusCode
    if ($status) {
        Write-Host ('A TotalPass retornou HTTP {0}. Confira as chaves e tente novamente.' -f [int]$status)
    } else {
        Write-Host 'Nao foi possivel confirmar a autenticacao. Confira a conexao e tente novamente.'
    }
} finally {
    $partnerKey.Dispose()
    $placeKey.Dispose()
    Remove-Variable body, response, data -ErrorAction SilentlyContinue
}
