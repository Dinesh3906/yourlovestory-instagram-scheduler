# Windows Task Scheduler registration script for Vercel Webhook Cron Trigger
# Run this script as Administrator to register the automated tasks.

# Verify Administrator privileges
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Warning "This script must be run as Administrator to register tasks."
    Write-Host "Please close this window, right-click on PowerShell and select 'Run as Administrator', then run this script again." -ForegroundColor Red
    exit 1
}

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "REGISTERING VERCEL WEBHOOK WITH WINDOWS TASK SCHEDULER" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""

# Default parameters (Modify if needed or prompt)
$defaultVercelUrl = "https://yourlovestory-instagram-scheduler.vercel.app"
$vercelUrl = Read-Host "Enter your Vercel deployment URL [Default: $defaultVercelUrl]"
if (-not $vercelUrl) {
    $vercelUrl = $defaultVercelUrl
}

# Clean trailing slash from URL
$vercelUrl = $vercelUrl.TrimEnd('/')

$cronSecret = Read-Host "Enter your Vercel CRON_SECRET (Leave empty if not configured)"

# Define Task Name
$taskName = "YourLoveStory_VercelCronTrigger"

# Create Triggers (9:00 AM, 12:00 PM, 9:00 PM)
$trigger1 = New-ScheduledTaskTrigger -Daily -At 9:00am
$trigger2 = New-ScheduledTaskTrigger -Daily -At 12:00pm
$trigger3 = New-ScheduledTaskTrigger -Daily -At 9:00pm
$triggers = @($trigger1, $trigger2, $trigger3)

# Construct PowerShell command to hit the Vercel API
$targetUrl = "$vercelUrl/api/cron/publish"
if ($cronSecret) {
    $psCommand = "Invoke-RestMethod -Uri '$targetUrl' -Headers @{'Authorization'='Bearer $cronSecret'} -Method Get"
} else {
    $psCommand = "Invoke-RestMethod -Uri '$targetUrl' -Method Get"
}

# Create Action (Runs powershell.exe hidden to trigger the URL)
$action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-WindowStyle Hidden -Command `"$psCommand`""

# Create Settings (Allow wake-to-run, retry on failure, etc.)
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -WakeToRun

# Register Task
Register-ScheduledTask -TaskName $taskName -Trigger $triggers -Action $action -Settings $settings -Description "Triggers the Vercel Your Love Story Instagram Scheduler queue publishing daily at 9am, 12pm, and 9pm." -Force | Out-Null

Write-Host ""
Write-Host "SUCCESS: Scheduled task '$taskName' registered successfully!" -ForegroundColor Green
Write-Host "It will call the Vercel publish API at 9:00 AM, 12:00 PM, and 9:00 PM daily." -ForegroundColor Green
Write-Host "Vercel URL: $vercelUrl" -ForegroundColor Gray
Write-Host "============================================================" -ForegroundColor Cyan
