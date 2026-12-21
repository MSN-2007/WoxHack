<#
.SYNOPSIS
    Adds email addresses to a Microsoft 365 Group or a distribution list.

.DESCRIPTION
    Reads a plain-text file with one email address per line, skips addresses that are
    already members, and adds the rest in batches. Writes a CSV log with success/failure.

    Run with -WhatIf first for a dry run. Then run without -WhatIf to make changes.

.PARAMETER Group
    The group email address or display name. Example: woxhack_26@woxsen.edu.in

.PARAMETER Path
    Path to the text file containing one email address per line.

.PARAMETER BatchSize
    How many addresses to add per API call. Default 50.

.PARAMETER Type
    Auto (default), UnifiedGroup, or DistributionList.
#>
[CmdletBinding(SupportsShouldProcess = $true)]
param(
    [Parameter(Mandatory = $true)]
    [string]$Group,

    [Parameter(Mandatory = $true)]
    [string]$Path,

    [int]$BatchSize = 50,

    [ValidateSet('Auto', 'UnifiedGroup', 'DistributionList')]
    [string]$Type = 'Auto'
)

$ErrorActionPreference = 'Stop'

function Read-Addresses {
    param([string]$FilePath)

    if (-not (Test-Path -LiteralPath $FilePath)) {
        throw "File not found: $FilePath"
    }

    $lines = Get-Content -LiteralPath $FilePath -ErrorAction Stop
    $valid = foreach ($line in $lines) {
        $value = $line.Trim()
        if (-not $value) { continue }
        if ($value.StartsWith('#')) { continue }
        $value = $value.Trim('"')
        if ($value -match '^[^@\s]+@[^@\s]+\.[^@\s]+$') {
            $value.ToLowerInvariant()
        }
    }

    return @($valid | Select-Object -Unique)
}

function Add-OneMember {
    param(
        [string]$Address,
        [string]$ResolvedType,
        [string]$GroupIdentity
    )

    if ($ResolvedType -eq 'UnifiedGroup') {
        Add-UnifiedGroupLinks -Identity $GroupIdentity -LinkType Members -Links $Address -ErrorAction Stop | Out-Null
    }
    else {
        Add-DistributionGroupMember -Identity $GroupIdentity -Members $Address -ErrorAction Stop | Out-Null
    }
}

function Add-Batch {
    param(
        [string[]]$Batch,
        [string]$ResolvedType,
        [string]$GroupIdentity,
        [bool]$WhatIfMode
    )

    $results = @()

    if ($WhatIfMode) {
        foreach ($address in $Batch) {
            $results += [pscustomobject]@{
                Email  = $address
                Success = $true
                Result = 'WhatIf'
                Error  = ''
            }
        }
        return $results
    }

    try {
        if ($ResolvedType -eq 'UnifiedGroup') {
            Add-UnifiedGroupLinks -Identity $GroupIdentity -LinkType Members -Links $Batch -ErrorAction Stop | Out-Null
        }
        else {
            Add-DistributionGroupMember -Identity $GroupIdentity -Members $Batch -ErrorAction Stop | Out-Null
        }

        foreach ($address in $Batch) {
            $results += [pscustomobject]@{
                Email  = $address
                Success = $true
                Result = 'Added'
                Error  = ''
            }
        }
    }
    catch {
        # If a batch fails (for example, one address is already a member), retry one at a time.
        foreach ($address in $Batch) {
            try {
                Add-OneMember -Address $address -ResolvedType $ResolvedType -GroupIdentity $GroupIdentity
                $results += [pscustomobject]@{
                    Email  = $address
                    Success = $true
                    Result = 'Added'
                    Error  = ''
                }
            }
            catch {
                $results += [pscustomobject]@{
                    Email  = $address
                    Success = $false
                    Result = 'Failed'
                    Error  = $_.Exception.Message
                }
            }
        }
    }

    return $results
}

$addresses = Read-Addresses -FilePath $Path
Write-Host "Read $($addresses.Count) unique valid address(es) from $Path"

if (-not (Get-Module -ListAvailable -Name ExchangeOnlineManagement)) {
    throw "ExchangeOnlineManagement module not found. Install it first with: Install-Module ExchangeOnlineManagement -Scope CurrentUser"
}

Import-Module ExchangeOnlineManagement -ErrorAction Stop
Connect-ExchangeOnline -ShowBanner:$false

try {
    $resolvedType = $Type

    if ($resolvedType -eq 'Auto') {
        $unifiedGroup = Get-UnifiedGroup -Identity $Group -ErrorAction SilentlyContinue
        if ($unifiedGroup) {
            $resolvedType = 'UnifiedGroup'
        }
        else {
            $distributionGroup = Get-DistributionGroup -Identity $Group -ErrorAction SilentlyContinue
            if ($distributionGroup) {
                $resolvedType = 'DistributionList'
            }
            else {
                throw "Could not find a Microsoft 365 Group or distribution group with identity '$Group'. Check the address and your permissions."
            }
        }
    }

    Write-Host "Target type: $resolvedType"

    $current = @()
    if ($resolvedType -eq 'UnifiedGroup') {
        $current = Get-UnifiedGroupLinks -Identity $Group -LinkType Members | ForEach-Object {
            if ($_.PrimarySmtpAddress) {
                $_.PrimarySmtpAddress.ToString()
            }
            elseif ($_.EmailAddress) {
                $_.EmailAddress.ToString()
            }
        }
    }
    else {
        $current = Get-DistributionGroupMember -Identity $Group | ForEach-Object {
            if ($_.PrimarySmtpAddress) {
                $_.PrimarySmtpAddress.ToString()
            }
            elseif ($_.EmailAddress) {
                $_.EmailAddress.ToString()
            }
        }
    }

    $currentSet = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
    foreach ($member in $current) {
        if ($member) {
            [void]$currentSet.Add($member.ToString().ToLowerInvariant())
        }
    }

    $todo = @($addresses | Where-Object { -not $currentSet.Contains($_) })

    Write-Host "Already members: $($addresses.Count - $todo.Count)"
    Write-Host "To add: $($todo.Count)"

    if ($todo.Count -eq 0) {
        Write-Host "Nothing to do."
        return
    }

    $whatIfMode = [bool]$WhatIfPreference
    $log = @()

    for ($i = 0; $i -lt $todo.Count; $i += $BatchSize) {
        $end = [Math]::Min($i + $BatchSize, $todo.Count)
        $batch = @($todo[$i..($end - 1)])
        $batchNumber = ([math]::Floor($i / $BatchSize)) + 1
        Write-Host "Processing batch $batchNumber ($($batch.Count) address(es))..."

        $log += Add-Batch -Batch $batch -ResolvedType $resolvedType -GroupIdentity $Group -WhatIfMode $whatIfMode
    }

    $logPath = Join-Path (Get-Location).Path ("group-add-log-{0}.csv" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))

    if ($whatIfMode) {
        $log | Export-Csv -LiteralPath $logPath -NoTypeInformation -Encoding UTF8 -WhatIf:$false
        Write-Host "Dry run complete. Would process: $($log.Count). No changes were made."
        Write-Host "Dry-run log: $logPath"
    }
    else {
        $log | Export-Csv -LiteralPath $logPath -NoTypeInformation -Encoding UTF8

        $successful = @($log | Where-Object { $_.Success }).Count
        Write-Host "Finished. Successful: $successful / $($log.Count)"
        Write-Host "Log: $logPath"

        if ($successful -ne $log.Count) {
            Write-Host "Some addresses failed. Review the CSV log before rerunning." -ForegroundColor Yellow
        }
    }
}
finally {
    Disconnect-ExchangeOnline -Confirm:$false -ErrorAction SilentlyContinue
}
