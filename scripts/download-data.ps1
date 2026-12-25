$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$data = Join-Path $root 'data'
New-Item -ItemType Directory -Force -Path $data | Out-Null
$archive = Join-Path $data 'official.zip'
Invoke-WebRequest -Uri 'https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797832421911-twiggy_genie_v1.zip' -OutFile $archive
Expand-Archive -LiteralPath $archive -DestinationPath $data -Force
Write-Host 'Dataset extracted to data/twiggy_genie_v1'
