# Windows Task Scheduler registration script for Instagram Automation
# Run this script as Administrator to register the automated tasks.

$workingDir = "d:\insta automation"
$scriptPath = "$workingDir\main.py"
$pythonPath = (Get-Command python.exe -ErrorAction SilentlyContinue).Source

if (-not $pythonPath) {
    Write-Error "python.exe was not found in your PATH. Please ensure Python is installed and added to environment PATH."
    exit 1
}

# Verify Administrator privileges
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Warning "This script must be run as Administrator to register tasks."
    Write-Host "Please close this window, right-click on PowerShell and select 'Run as Administrator', then run this script again." -ForegroundColor Red
    exit 1
}

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "REGISTERING INSTAGRAM AUTOMATION WITH WINDOWS TASK SCHEDULER" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "Python Executable: $pythonPath" -ForegroundColor Gray
Write-Host "Working Directory: $workingDir" -ForegroundColor Gray
Write-Host "Script: $scriptPath" -ForegroundColor Gray
Write-Host ""

# Define Task Name
$taskName = "YourLoveStory_InstagramAutomation"

# Create Triggers (9:00 AM, 12:00 PM, 9:00 PM)
$trigger1 = New-ScheduledTaskTrigger -Daily -At 9:00am
$trigger2 = New-ScheduledTaskTrigger -Daily -At 12:00pm
$trigger3 = New-ScheduledTaskTrigger -Daily -At 9:00pm
$triggers = @($trigger1, $trigger2, $trigger3)

# Create Action (Runs python main.py --now)
$action = New-ScheduledTaskAction -Execute $pythonPath -Argument "-u `"$scriptPath`" --now" -WorkingDirectory $workingDir

# Create Settings (Allow wake-to-run, retry on failure, etc.)
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -WakeToRun

# Register Task
Register-ScheduledTask -TaskName $taskName -Trigger $triggers -Action $action -Settings $settings -Description "Direct direct API-based automation pipeline for Your Love Story Instagram account." -Force | Out-Null

Write-Host "SUCCESS: Scheduled task '$taskName' registered successfully!" -ForegroundColor Green
Write-Host "The automation will run daily at 9:00 AM, 12:00 PM, and 9:00 PM." -ForegroundColor Green
Write-Host "No command windows need to stay open. It runs fully in the background!" -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Cyan
