$ErrorActionPreference = "Stop"
Push-Location (Split-Path $PSScriptRoot)
try {
    $python = if (Test-Path work/python/python.exe) { ".\work\python\python.exe" } else { "python" }
    & $python -X utf8 -m unittest discover -s tests
    if ($LASTEXITCODE) { throw "Python checks failed" }
    $suites = Get-ChildItem tests/*.test.cjs
    node --test $suites.FullName
    if ($LASTEXITCODE) { throw "Review checks failed" }
    Get-ChildItem outputs/lab.js,outputs/ui/*.js | ForEach-Object {
        node --check $_.FullName
        if ($LASTEXITCODE) { throw "Browser checks failed" }
    }
    if (Test-Path .git) {
        & $python -X utf8 tools/check_release.py
        if ($LASTEXITCODE) { throw "Release file checks failed" }
    }
} finally {
    Pop-Location
}
