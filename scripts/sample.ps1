param([int]$Root)
$ErrorActionPreference='Stop'
$all=Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,WorkingSetSize,Name
$ids=@($Root)
do{
 $children=@($all | Where-Object { $_.ParentProcessId -in $ids -and $_.ProcessId -notin $ids } | Select-Object -ExpandProperty ProcessId)
 $ids+=$children
}while($children.Count)
$perf=Get-CimInstance Win32_PerfFormattedData_PerfProc_Process -Property IDProcess,WorkingSetPrivate,Name
function Show-MemorySample($members) {
 $private=$perf | Where-Object {$_.IDProcess -in $members.ProcessId}
 [PSCustomObject]@{Count=@($members).Count;WorkingMiB=[math]::Round(($members | Measure-Object WorkingSetSize -Sum).Sum/1MB,1);PrivateMiB=[math]::Round(($private|Measure-Object WorkingSetPrivate -Sum).Sum/1MB,1)}
}
Show-MemorySample ($all | Where-Object ProcessId -in $ids)
$ollama = @($all | Where-Object Name -like 'ollama*')
Show-MemorySample ($all | Where-Object { $_.ProcessId -in $ollama.ProcessId -or ($_.ParentProcessId -in $ollama.ProcessId -and $_.Name -like 'llama-server*') })