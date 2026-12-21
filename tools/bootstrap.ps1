[CmdletBinding()]
param(
    [string]$Apk,
    [ValidateSet("Install","Doctor","Repair")][string]$Mode="Install",
    [switch]$Isolated
)
$ErrorActionPreference="Stop"
$env:PSModulePath="$PSHOME\Modules;$env:PSModulePath"
Set-Location (Split-Path -Parent $PSScriptRoot)
$root=(Get-Location).Path
$python=Join-Path $root "work\python\python.exe"
$cache=Join-Path $root "work\downloads"
$game=Get-Content -Raw -LiteralPath (Join-Path $root "game.json") | ConvertFrom-Json
$expected=$game.sha256
if (!$Apk) { $Apk=Join-Path $root "work\Clash.apk" }
if (![Environment]::Is64BitOperatingSystem) { throw "Windows x64 is required." }
foreach ($tool in "git.exe","tar.exe","curl.exe") { Get-Command $tool -ErrorAction Stop | Out-Null }
if ($Mode -ne "Doctor") {
    if (!(Test-Path -LiteralPath $Apk -PathType Leaf)) { throw "Supply your universal $($game.version) APK with -Apk or put it at work\Clash.apk" }
    if ((Get-FileHash -LiteralPath $Apk -Algorithm SHA256).Hash -ne $expected) { throw "APK checksum mismatch. No installation started." }
    $Apk=(Resolve-Path -LiteralPath $Apk).Path
}
function Get-CheckedFile($Url,$Name,$Hash) {
    $file=Join-Path $cache $Name
    if ((Test-Path -LiteralPath $file) -and (Get-FileHash -LiteralPath $file).Hash -eq $Hash) {return $file}
    & curl.exe -fsSL --retry 3 --proto '=https' --proto-redir '=https' $Url -o "$file.part"
    if ($LASTEXITCODE -ne 0 -or (Get-FileHash -LiteralPath "$file.part").Hash -ne $Hash) {throw "Download or digest failed for $Name"}
    Move-Item -LiteralPath "$file.part" -Destination $file -Force
    return $file
}
$system="work\python"
$ready=(Test-Path $python) -and (Test-Path "$system\python312.zip") -and (Test-Path "$system\python312.dll") -and (Test-Path "$system\python312._pth") -and (Test-Path "$system\Lib\site-packages\pip\__main__.py")
if ($ready) {
    & $python -B -c "import sys,pip,sqlite3,ssl; assert sys.version_info[:3]==(3,12,10) and any(p.endswith('village-viewer') for p in sys.path)"
    $ready=($LASTEXITCODE -eq 0)
}
if (!$ready) {
    if ($Mode -eq "Doctor") { throw "Embedded Python or pip missing or damaged. Run Install.cmd -Mode Repair." }
    New-Item -ItemType Directory -Force $cache | Out-Null
    $zip=Get-CheckedFile "https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-amd64.zip" "python.zip" "4ACBED6DD1C744B0376E3B1CF57CE906F9DC9E95E68824584C8099A63025A3C3"
    $pip=Get-CheckedFile "https://files.pythonhosted.org/packages/81/58/267b69da183283de67d6f1567dca30b7725f556a5a96451a096e426097e4/pip-26.3.1-py3-none-any.whl" "pip.whl" "5a08f47025d7d2502ca1434017098ba9ad26ab253cbfde8065aa4accc0d22afb"
    $stage="work\python-"+[guid]::NewGuid().ToString("N")
    New-Item -ItemType Directory -Force "$stage\Lib\site-packages" | Out-Null
    & tar.exe -xf $zip -C $stage
    if ($LASTEXITCODE) { throw "Python unpack failed" }
    & tar.exe -xf $pip -C "$stage\Lib\site-packages"
    if ($LASTEXITCODE) { throw "pip unpack failed" }
    @("python312.zip",".","../engine/tools/clash-replay","../engine/tools/village-viewer","Lib/site-packages","../engine/tools/share-link-resolver","../engine/tools/game-data","..","../sc") | Set-Content "$stage\python312._pth" -Encoding ASCII
    if (Test-Path $system) { Move-Item -LiteralPath $system -Destination "$stage.previous" }
    Move-Item -LiteralPath $stage -Destination $system
}
$arguments=@("-B","-X","utf8","tools/install.py","--mode",$Mode,"--apk",$Apk)
if ($Isolated) {$arguments+="--isolated"}
& $python @arguments
exit $LASTEXITCODE
