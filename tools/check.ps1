$ErrorActionPreference = "Stop"
Push-Location (Split-Path $PSScriptRoot)
try {
    $python = if (Test-Path work/python/python.exe) { ".\work\python\python.exe" } else { "python" }
    & $python -X utf8 -m unittest discover -s tests
    if ($LASTEXITCODE) { throw "Python checks failed" }
    node --test tests/review.test.cjs tests/base-view.test.cjs
    if ($LASTEXITCODE) { throw "Review checks failed" }
    Get-ChildItem outputs/lab.js,outputs/ui/*.js | ForEach-Object {
        node --check $_.FullName
        if ($LASTEXITCODE) { throw "Browser checks failed" }
    }
} finally {
    Pop-Location
}
