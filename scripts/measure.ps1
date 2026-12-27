# Sample only the new instance and descendants. Close other instances of the same executable first.
param([string]$Exe="$env:LOCALAPPDATA\LiteAI\liteai.exe", [ValidateRange(1,300)][int]$Warmup=10, [ValidateRange(1,600)][int]$Duration=15)
$ErrorActionPreference='Stop'
if (Get-Process liteai -ErrorAction SilentlyContinue | Where-Object Path -eq (Resolve-Path $Exe).Path) { throw 'Close other LiteAI instances first.' }
$clock=[Diagnostics.Stopwatch]::StartNew()
$process=Start-Process -FilePath (Resolve-Path $Exe) -WindowStyle Hidden -PassThru
function Get-LiteAITreeSample {
    $all=Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,WorkingSetSize,UserModeTime,KernelModeTime
    $ids=@($process.Id)
    do {
        $children=@($all | Where-Object { $_.ParentProcessId -in $ids -and $_.ProcessId -notin $ids } | Select-Object -ExpandProperty ProcessId)
        $ids+=$children
    } while ($children.Count)
    $members=@($all | Where-Object { $_.ProcessId -in $ids })
    $cpu=($members | ForEach-Object { [double]$_.UserModeTime + [double]$_.KernelModeTime } | Measure-Object -Sum).Sum
    $perf=Get-CimInstance Win32_PerfFormattedData_PerfProc_Process -Property IDProcess,WorkingSetPrivate,Name | Where-Object { $_.IDProcess -in $ids }
    if ($perf.Count -ne $members.Count) {throw 'Incomplete process sample'}
    [PSCustomObject]@{PrivateMiB=[math]::Round(($perf | Measure-Object WorkingSetPrivate -Sum).Sum/1MB,1); RustPrivateMiB=[math]::Round(($perf | Where-Object IDProcess -eq $process.Id).WorkingSetPrivate/1MB,1); Members=$members.Count; MemoryMiB=[math]::Round(($members | Measure-Object WorkingSetSize -Sum).Sum/1MB,1); CpuSeconds=$cpu/1e7; Seconds=$clock.Elapsed.TotalSeconds }
}
try {
    while (!$process.MainWindowHandle -and !$process.HasExited -and $clock.Elapsed.TotalSeconds -lt 20) {Start-Sleep -Milliseconds 80; $process.Refresh()}
    if ($process.HasExited) {throw 'Application exited early.'}
    if ($process.MainWindowHandle) {Write-Output "Window handle after $($clock.ElapsedMilliseconds) ms"}
    Start-Sleep -Seconds $Warmup
    $start=Get-LiteAITreeSample
    Start-Sleep -Seconds $Duration
    $end=Get-LiteAITreeSample
    $start
    $end
    if ($start.Members -eq $end.Members -and $end.CpuSeconds -ge $start.CpuSeconds) {
        $load=100*($end.CpuSeconds-$start.CpuSeconds)/($end.Seconds-$start.Seconds)/[Environment]::ProcessorCount
        Write-Output "Approximate CPU percent $([math]::Round($load,2))"
    }
} finally {
    if (!$process.HasExited) { [void]$process.CloseMainWindow(); [void]$process.WaitForExit(10000) }
}