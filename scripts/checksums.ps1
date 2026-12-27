$ErrorActionPreference = 'Stop'
$version = (Get-Content -Raw package.json | ConvertFrom-Json).version
New-Item -ItemType Directory -Force release | Out-Null
$files = Get-ChildItem src-tauri/target/release/bundle -Recurse -File |
    Where-Object { $_.Name.StartsWith("LiteAI_$($version)_") -and $_.Name -match '(-setup\.exe|\.msi)$' }
if (!$files) { throw "No installers found for $version" }
foreach ($file in $files) {
    Copy-Item -LiteralPath $file.FullName -Destination release
}
Get-ChildItem release -File | Where-Object { $_.Name -match '^LiteAI_.*\.(exe|msi|zip)$' } |
    Sort-Object Name | ForEach-Object {
        $hash = Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256
        "$($hash.Hash.ToLower())  $($_.Name)"
    } | Set-Content -Encoding ascii release/SHA256SUMS.txt
foreach ($entry in Get-Content release/SHA256SUMS.txt) {
    $hash, $name = $entry -split '  ', 2
    if ((Get-FileHash -LiteralPath "release/$name" -Algorithm SHA256).Hash -ne $hash) {
        throw "Checksum mismatch for $name"
    }
}