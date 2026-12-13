param(
    [int]$Port = 8765,
    # 仅供自动测试：处理指定数量的请求后自然退出，覆盖 finally 清理路径。
    [int]$StopAfterRequests = 0
)

# 仅用于本地检查的串行静态 HTTP 服务；并发数字不代表线上性能。
# Windows PowerShell 5.1 默认优先进程内 gzip，避免每个请求 spawn Node Brotli。
# 显式测 Brotli 后备时请求加 ?enc=br；原生 BrotliStream 可用时自动优先 Brotli。
# 用法：powershell -ExecutionPolicy Bypass -File tools/serve.ps1 -Port 8765

[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$OutputEncoding = [Console]::OutputEncoding
$ErrorActionPreference = "Continue"
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot ".."))
$rootFull = [IO.Path]::GetFullPath($root)
$rootPrefix = $rootFull.TrimEnd(
    [IO.Path]::DirectorySeparatorChar,
    [IO.Path]::AltDirectorySeparatorChar
) + [IO.Path]::DirectorySeparatorChar
$cacheRoot = [IO.Path]::GetFullPath(
    (Join-Path ([IO.Path]::GetTempPath()) "tdtimer-serve-cache")
)
$cacheSessionDir = [IO.Path]::GetFullPath(
    (Join-Path $cacheRoot ([guid]::NewGuid().ToString("N")))
)
$cacheSessionCreated = $false
$lastRequestError = $null
$repeatedRequestErrorCount = 0
$servedRequestCount = 0

if (
    $cacheSessionDir.Equals($rootFull, [StringComparison]::OrdinalIgnoreCase) -or
    $cacheSessionDir.StartsWith($rootPrefix, [StringComparison]::OrdinalIgnoreCase)
) {
    Write-Host "启动失败：压缩缓存目录不能位于项目 web 根内"
    exit 1
}

# 强杀进程可能留下旧会话目录；启动时只清超过 24 小时且删除成功的目录。
if (Test-Path -LiteralPath $cacheRoot -PathType Container) {
    $cacheRootPrefix = $cacheRoot.TrimEnd(
        [IO.Path]::DirectorySeparatorChar,
        [IO.Path]::AltDirectorySeparatorChar
    ) + [IO.Path]::DirectorySeparatorChar
    $staleCutoffUtc = [DateTime]::UtcNow.AddHours(-24)
    foreach ($session in Get-ChildItem -LiteralPath $cacheRoot -Directory -Force) {
        $sessionFull = [IO.Path]::GetFullPath($session.FullName)
        if (
            $sessionFull.Equals($cacheSessionDir, [StringComparison]::OrdinalIgnoreCase) -or
            -not $sessionFull.StartsWith($cacheRootPrefix, [StringComparison]::OrdinalIgnoreCase) -or
            $session.LastWriteTimeUtc -ge $staleCutoffUtc
        ) {
            continue
        }
        # 正在使用的文件会因共享锁删除失败；保守跳过，不在请求路径重试。
        Remove-Item -LiteralPath $sessionFull -Recurse -Force -ErrorAction SilentlyContinue
    }
}

$listener = New-Object System.Net.Sockets.TcpListener([Net.IPAddress]::Loopback, $Port)
try {
    $listener.Start()
} catch {
    Write-Host ((
        "启动失败：无法监听端口 {0}，可能已被占用。" +
        "请关闭占用进程或改用 -Port 8904。"
    ) -f $Port)
    exit 1
}

if (-not $listener.Server.IsBound) {
    Write-Host "启动失败：监听器未进入已监听状态，请更换端口后重试。"
    exit 1
}

$hasNativeBrotli = $null -ne [type]::GetType(
    "System.IO.Compression.BrotliStream, System.IO.Compression.Brotli"
)
$hasNode = $null -ne (Get-Command node -ErrorAction SilentlyContinue)
Write-Host "serving $root at http://127.0.0.1:$Port/"
Write-Host "cache session: $cacheSessionDir"
if ($hasNativeBrotli) {
    Write-Host "compression: 原生 brotli / gzip"
} else {
    Write-Host "compression: 默认 gzip；?enc=br 显式测试 Node brotli 后备"
}

function Get-EncodingQuality([string]$acceptEncoding, [string]$name) {
    if ([string]::IsNullOrWhiteSpace($acceptEncoding)) { return -1 }
    foreach ($item in $acceptEncoding.Split(",")) {
        $parts = $item.Split(";")
        if ($parts[0].Trim().ToLowerInvariant() -ne $name) { continue }
        $quality = 1.0
        foreach ($parameter in $parts | Select-Object -Skip 1) {
            $pair = $parameter.Split("=", 2)
            if ($pair.Length -eq 2 -and $pair[0].Trim().ToLowerInvariant() -eq "q") {
                $parsed = 0.0
                if ([double]::TryParse($pair[1].Trim(), [ref]$parsed)) { $quality = $parsed }
            }
        }
        return $quality
    }
    return -1
}

function Get-CacheFilePath(
    [string]$filePath,
    [long]$ticks,
    [long]$length,
    [string]$encoding
) {
    $keyText = "{0}|{1}|{2}|{3}" -f $filePath, $ticks, $length, $encoding
    $sha = [Security.Cryptography.SHA256]::Create()
    try {
        $bytes = [Text.Encoding]::UTF8.GetBytes($keyText)
        $digest = $sha.ComputeHash($bytes)
    } finally {
        $sha.Dispose()
    }
    $hash = [BitConverter]::ToString($digest).Replace("-", "").ToLowerInvariant()
    return Join-Path $cacheSessionDir "$hash.bin"
}

function Write-NodeBrotliFile([string]$filePath, [string]$outputPath) {
    # 只有显式请求 ?enc=br 时才使用 Node 内置 zlib 这一后备路径。
    $broProcess = [System.Activator]::CreateInstance([System.Diagnostics.Process])
    if ($null -eq $broProcess) { throw "无法创建 Node brotli 进程对象" }
    $broProcess.StartInfo.FileName = "node"
    $broProcess.StartInfo.WorkingDirectory = $PSScriptRoot
    $broProcess.StartInfo.Arguments = "serve-brotli.mjs"
    $broProcess.StartInfo.UseShellExecute = $false
    $broProcess.StartInfo.RedirectStandardInput = $true
    $broProcess.StartInfo.RedirectStandardOutput = $true
    $broProcess.StartInfo.RedirectStandardError = $true
    $broProcess.StartInfo.CreateNoWindow = $true
    [void]$broProcess.Start()

    $outputStream = [IO.File]::Open(
        $outputPath,
        [IO.FileMode]::CreateNew,
        [IO.FileAccess]::Write,
        [IO.FileShare]::None
    )
    $exitCode = $null
    $errorText = ""
    try {
        $copyTask = $broProcess.StandardOutput.BaseStream.CopyToAsync($outputStream)
        $errorTask = $broProcess.StandardError.ReadToEndAsync()
        $sourceStream = [IO.File]::OpenRead($filePath)
        try {
            $writeTask = $sourceStream.CopyToAsync($broProcess.StandardInput.BaseStream)
            [void]$writeTask.GetAwaiter().GetResult()
            $broProcess.StandardInput.Close()
        } finally {
            $sourceStream.Dispose()
        }
        $broProcess.WaitForExit()
        [void]$copyTask.GetAwaiter().GetResult()
        $exitCode = $broProcess.ExitCode
        if ($exitCode -ne 0) {
            $errorText = $errorTask.GetAwaiter().GetResult()
        }
    } finally {
        $outputStream.Dispose()
        $broProcess.Dispose()
    }
    if ($exitCode -ne 0) {
        throw "Node brotli 压缩失败: $errorText"
    }
}

function Get-CompressedFile(
    [string]$filePath,
    [long]$ticks,
    [long]$length,
    [string]$encoding
) {
    if (
        -not $script:cacheSessionCreated -or
        -not (Test-Path -LiteralPath $cacheSessionDir -PathType Container)
    ) {
        [void](New-Item -ItemType Directory -Path $cacheSessionDir -Force)
        $script:cacheSessionCreated = $true
    }

    $cachePath = Get-CacheFilePath $filePath $ticks $length $encoding
    if (Test-Path -LiteralPath $cachePath -PathType Leaf) {
        return @{ Path = $cachePath; Hit = $true }
    }

    $temporaryPath = "$cachePath.$([guid]::NewGuid().ToString("N")).tmp"
    try {
        if ($encoding -eq "gzip") {
            $source = [IO.File]::OpenRead($filePath)
            try {
                $target = [IO.File]::Open(
                    $temporaryPath,
                    [IO.FileMode]::CreateNew,
                    [IO.FileAccess]::Write,
                    [IO.FileShare]::None
                )
                try {
                    $compressor = New-Object System.IO.Compression.GZipStream(
                        $target,
                        [IO.Compression.CompressionLevel]::Optimal,
                        $true
                    )
                    try { $source.CopyTo($compressor) } finally { $compressor.Dispose() }
                } finally {
                    $target.Dispose()
                }
            } finally {
                $source.Dispose()
            }
        } elseif ($encoding -eq "br" -and $hasNativeBrotli) {
            $source = [IO.File]::OpenRead($filePath)
            try {
                $target = [IO.File]::Open(
                    $temporaryPath,
                    [IO.FileMode]::CreateNew,
                    [IO.FileAccess]::Write,
                    [IO.FileShare]::None
                )
                try {
                    $compressor = New-Object System.IO.Compression.BrotliStream(
                        $target,
                        [IO.Compression.CompressionLevel]::Optimal,
                        $true
                    )
                    try { $source.CopyTo($compressor) } finally { $compressor.Dispose() }
                } finally {
                    $target.Dispose()
                }
            } finally {
                $source.Dispose()
            }
        } elseif ($encoding -eq "br" -and $hasNode) {
            Write-NodeBrotliFile $filePath $temporaryPath
        } else {
            throw "当前环境无法生成 $encoding 压缩内容"
        }

        # 临时文件与最终缓存同目录；写完整后再改名，避免读到半成品。
        Move-Item -LiteralPath $temporaryPath -Destination $cachePath -Force
    } finally {
        if (Test-Path -LiteralPath $temporaryPath) {
            Remove-Item -LiteralPath $temporaryPath -Force -ErrorAction SilentlyContinue
        }
    }
    return @{ Path = $cachePath; Hit = $false }
}

function Get-ForcedEncoding([string]$rawUrl) {
    $questionIndex = $rawUrl.IndexOf("?")
    if ($questionIndex -lt 0) { return $null }
    $query = $rawUrl.Substring($questionIndex + 1)
    foreach ($item in $query.Split("&")) {
        $pair = $item.Split("=", 2)
        if ($pair.Length -eq 2 -and $pair[0] -eq "enc") {
            $value = [Uri]::UnescapeDataString($pair[1]).ToLowerInvariant()
            if ($value -in @("br", "gzip", "identity")) { return $value }
        }
    }
    return $null
}

function Write-RequestError([string]$message) {
    if ($message -eq $lastRequestError) {
        $script:repeatedRequestErrorCount++
    } else {
        if ($script:repeatedRequestErrorCount -gt 1) {
            Write-Host "request error 摘要：上一异常连续重复 $script:repeatedRequestErrorCount 次"
        }
        $script:lastRequestError = $message
        $script:repeatedRequestErrorCount = 1
        Write-Host "request error: $message"
        return
    }

    if ($script:repeatedRequestErrorCount -in @(10, 100, 1000)) {
        Write-Host (
            "request error 摘要：同一异常连续重复 " +
            "$script:repeatedRequestErrorCount 次"
        )
    }
}

try {
    while ($listener.Server.IsBound) {
        try {
            $client = $listener.AcceptTcpClient()
        } catch {
            if (-not $listener.Server.IsBound) {
                Write-Host "服务错误：监听器已停止，退出 accept 循环。"
                break
            }
            Write-RequestError $_.Exception.Message
            continue
        }

        try {
            $stream = $client.GetStream()
            $reader = New-Object System.IO.StreamReader(
                $stream,
                [Text.Encoding]::ASCII,
                $false,
                1024,
                $true
            )
            $requestLine = $reader.ReadLine()
            if (-not $requestLine) { continue }

            $requestHeaders = @{}
            while ($true) {
                $line = $reader.ReadLine()
                if ($line -eq $null -or $line -eq "") { break }
                $separator = $line.IndexOf(":")
                if ($separator -gt 0) {
                    $headerName = $line.Substring(0, $separator).Trim().ToLowerInvariant()
                    $requestHeaders[$headerName] = $line.Substring($separator + 1).Trim()
                }
            }

            $parts = $requestLine -split " "
            $method = $parts[0]
            $rawUrl = $parts[1]
            $pathPart = ($rawUrl -split "\?")[0]
            $pathError = $false
            try {
                $rel = [Uri]::UnescapeDataString($pathPart.TrimStart("/"))
                if ([string]::IsNullOrWhiteSpace($rel)) { $rel = "index.html" }
                $full = [IO.Path]::GetFullPath((Join-Path $root $rel))
            } catch {
                $pathError = $true
                $full = $rootFull
            }
            $insideRoot = $full.Equals(
                $rootFull,
                [StringComparison]::OrdinalIgnoreCase
            ) -or $full.StartsWith(
                $rootPrefix,
                [StringComparison]::OrdinalIgnoreCase
            )

            $status = "200 OK"
            $contentType = "application/octet-stream"
            $body = [byte[]]@()
            $encoding = $null
            $etag = $null
            $contentLength = $null
            $compressible = $false
            $servePath = $null
            $sourceTicks = 0
            $sourceLength = 0
            # X-Cache 仅供本地开发服务诊断，不影响生产协议。
            $cacheStatus = $null
            $rangeStart = $null
            $rangeEnd = $null
            $contentRange = $null

            if ($method -ne "GET" -and $method -ne "HEAD") {
                $status = "405 Method Not Allowed"
                $body = [Text.Encoding]::UTF8.GetBytes("method not allowed")
                $contentLength = $body.Length
            } elseif ($pathError) {
                $status = "404 Not Found"
                $body = [Text.Encoding]::UTF8.GetBytes("not found")
                $contentLength = $body.Length
            } elseif (-not $insideRoot) {
                $status = "403 Forbidden"
                $body = [Text.Encoding]::UTF8.GetBytes("forbidden")
                $contentLength = $body.Length
            } elseif (-not (Test-Path -LiteralPath $full -PathType Leaf)) {
                $status = "404 Not Found"
                $body = [Text.Encoding]::UTF8.GetBytes("not found")
                $contentLength = $body.Length
            } else {
                $ext = [IO.Path]::GetExtension($full).ToLowerInvariant()
                $contentType = switch ($ext) {
                    ".html" { "text/html; charset=utf-8" }
                    ".js"   { "text/javascript; charset=utf-8" }
                    ".mjs"  { "text/javascript; charset=utf-8" }
                    ".css"  { "text/css; charset=utf-8" }
                    ".json" { "application/json; charset=utf-8" }
                    ".map"  { "application/json; charset=utf-8" }
                    ".svg"  { "image/svg+xml; charset=utf-8" }
                    ".png"  { "image/png" }
                    default { "application/octet-stream" }
                }
                $compressible = $ext -in @(
                    ".js", ".mjs", ".json", ".css", ".svg", ".html", ".map"
                )
                $fileInfo = Get-Item -LiteralPath $full
                $sourceTicks = $fileInfo.LastWriteTimeUtc.Ticks
                $sourceLength = [long]$fileInfo.Length

                # 分片 PDB 依赖 HTTP Range：只对不可压缩二进制生效，
                # 避免 Range 与 Content-Encoding 的偏移语义冲突。
                $rangeHeader = $requestHeaders["range"]
                if (-not $compressible -and -not [string]::IsNullOrWhiteSpace($rangeHeader)) {
                    $rangeStart = $null
                    $rangeEnd = $null
                    if ($rangeHeader -match '^bytes=(\d*)-(\d*)$') {
                        $startText = $Matches[1]
                        $endText = $Matches[2]
                        if ($startText -ne "") { $rangeStart = [long]$startText }
                        if ($endText -ne "") { $rangeEnd = [long]$endText }
                        if ($null -eq $rangeStart -and $null -eq $rangeEnd) {
                            $rangeStart = -1
                        } elseif ($null -eq $rangeStart) {
                            $rangeStart = [Math]::Max(0, $sourceLength - $rangeEnd)
                            $rangeEnd = $sourceLength - 1
                        } elseif ($null -eq $rangeEnd) {
                            $rangeEnd = $sourceLength - 1
                        }
                    } else {
                        $rangeStart = -1
                    }

                    if (
                        $rangeStart -lt 0 -or
                        $rangeStart -ge $sourceLength -or
                        $rangeEnd -lt $rangeStart
                    ) {
                        $status = "416 Range Not Satisfiable"
                        $body = [Text.Encoding]::UTF8.GetBytes("range not satisfiable")
                        $contentLength = $body.Length
                        $contentRange = "bytes */$sourceLength"
                    } else {
                        $rangeEnd = [Math]::Min($rangeEnd, $sourceLength - 1)
                        $status = "206 Partial Content"
                        $contentRange = "bytes $rangeStart-$rangeEnd/$sourceLength"
                    }
                }

                if ($compressible) {
                    $acceptEncoding = $requestHeaders["accept-encoding"]
                    $forcedEncoding = Get-ForcedEncoding $rawUrl
                    $brQuality = Get-EncodingQuality $acceptEncoding "br"
                    $gzipQuality = Get-EncodingQuality $acceptEncoding "gzip"

                    if ($forcedEncoding) {
                        $encoding = if ($forcedEncoding -eq "identity") { $null } else {
                            $forcedEncoding
                        }
                    } elseif ($hasNativeBrotli -and $brQuality -gt 0) {
                        $encoding = "br"
                    } elseif ($gzipQuality -gt 0) {
                        $encoding = "gzip"
                    }
                    # 无原生 Brotli 且客户端只接受 br 时发送 identity；
                    # 不为了“看起来像线上”而在默认路径每请求 spawn Node。
                }
            }

            if ($status -eq "200 OK") {
                if ($encoding) {
                    $compressed = Get-CompressedFile `
                        $full $sourceTicks $sourceLength $encoding
                    $servePath = $compressed.Path
                    $cacheStatus = if ($compressed.Hit) { "hit" } else { "miss" }
                } else {
                    $servePath = $full
                }
                $contentLength = (Get-Item -LiteralPath $servePath).Length
                if ($compressible) {
                    $encodingTag = if ($encoding) { $encoding } else { "id" }
                    $etag = 'W/"' + $sourceTicks + "-" + $sourceLength +
                        "-" + $encodingTag + '"'
                }
            } elseif ($status -eq "206 Partial Content") {
                $servePath = $full
                $contentLength = $rangeEnd - $rangeStart + 1
            }

            $headerLines = @(
                "HTTP/1.1 $status",
                "Content-Type: $contentType",
                "Connection: close",
                "Cache-Control: no-store"
            )
            if ($null -ne $contentLength) { $headerLines += "Content-Length: $contentLength" }
            if ($etag) { $headerLines += "ETag: $etag" }
            if ($compressible) { $headerLines += "Vary: Accept-Encoding" }
            if ($encoding) { $headerLines += "Content-Encoding: $encoding" }
            if ($encoding -and $cacheStatus) { $headerLines += "X-Cache: $cacheStatus" }
            if ($contentRange) {
                $headerLines += "Content-Range: $contentRange"
                $headerLines += "Accept-Ranges: bytes"
            }
            $header = ($headerLines -join "`r`n") + "`r`n`r`n"
            $headerBytes = [Text.Encoding]::ASCII.GetBytes($header)
            $stream.Write($headerBytes, 0, $headerBytes.Length)

            if ($method -ne "HEAD") {
                if ($status -eq "200 OK") {
                    $input = [IO.File]::Open(
                        $servePath,
                        [IO.FileMode]::Open,
                        [IO.FileAccess]::Read,
                        [IO.FileShare]::Read
                    )
                    try { $input.CopyTo($stream) } finally { $input.Dispose() }
                } elseif ($status -eq "206 Partial Content") {
                    $input = [IO.File]::Open(
                        $servePath,
                        [IO.FileMode]::Open,
                        [IO.FileAccess]::Read,
                        [IO.FileShare]::Read
                    )
                    try {
                        $input.Position = $rangeStart
                        $remaining = $contentLength
                        $buffer = New-Object byte[] 65536
                        while ($remaining -gt 0) {
                            $want = [int][Math]::Min([long]$buffer.Length, $remaining)
                            $read = $input.Read($buffer, 0, $want)
                            if ($read -le 0) { break }
                            $stream.Write($buffer, 0, $read)
                            $remaining -= $read
                        }
                    } finally { $input.Dispose() }
                } else {
                    $stream.Write($body, 0, $body.Length)
                }
            }
            $stream.Flush()
        } catch {
            Write-RequestError "$($_.Exception.Message) at $($_.ScriptStackTrace)"
        } finally {
            try { $client.Close() } catch {}
            $servedRequestCount++
            if (
                $StopAfterRequests -gt 0 -and
                $servedRequestCount -ge $StopAfterRequests
            ) {
                try { $listener.Stop() } catch {}
            }
        }
    }
} finally {
    try { $listener.Stop() } catch {}
    if ($script:cacheSessionCreated) {
        $safePrefix = $cacheRoot.TrimEnd(
            [IO.Path]::DirectorySeparatorChar,
            [IO.Path]::AltDirectorySeparatorChar
        ) + [IO.Path]::DirectorySeparatorChar
        if ($cacheSessionDir.StartsWith($safePrefix, [StringComparison]::OrdinalIgnoreCase)) {
            Remove-Item -LiteralPath $cacheSessionDir -Recurse -Force -ErrorAction SilentlyContinue
        }
    }
}
