$env:GIT_EDITOR = 'true'
git rebase main 2>&1 | Select-Object -Last 2
for ($i = 0; $i -lt 12; $i++) {
    $conflicts = git diff --name-only --diff-filter=U
    if (-not $conflicts) { break }
    Write-Output "resolving: $conflicts"
    node tools/build-arch-map.mjs | Out-Null
    git add -A
    git rebase --continue 2>&1 | Select-Object -Last 1
}
git status --short
git log --oneline -9
