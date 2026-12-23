param(
  [int]$Port = 8080,
  [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$DataDir = Join-Path $Root 'data'
$DbFile = Join-Path $DataDir 'apartment_db.json'

if (-not (Test-Path $DataDir)) {
  New-Item -ItemType Directory -Path $DataDir -Force | Out-Null
}

$listener = New-Object System.Net.HttpListener
$boundPort = $Port
$started = $false

for ($try = 0; $try -lt 10; $try++) {
  $candidate = $Port + $try
  $listener = New-Object System.Net.HttpListener
  $listener.Prefixes.Add("http://localhost:$candidate/")
  try {
    $listener.Start()
    $boundPort = $candidate
    $started = $true
    break
  } catch {
    try { $listener.Close() } catch {}
  }
}

if (-not $started) {
  Write-Error "Unable to bind any local port starting from $Port."
  exit 1
}

$Url = "http://localhost:$boundPort/"
Write-Host "Anu Mithila Vana Maintenance Website running at $Url"
Write-Host "Database file: $DbFile"
Write-Host "Press Ctrl+C to stop the server."

if (-not $NoBrowser) {
  Start-Process $Url
}

$MimeTypes = @{
  '.html' = 'text/html; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.js'   = 'application/javascript; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.svg'  = 'image/svg+xml'
  '.png'  = 'image/png'
  '.jpg'  = 'image/jpeg'
  '.jpeg' = 'image/jpeg'
  '.ico'  = 'image/x-icon'
}

$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)

try {
  while ($listener.IsListening) {
    $asyncTask = $listener.GetContextAsync()
    while (-not $asyncTask.AsyncWaitHandle.WaitOne(250)) { }
    $ctx = $asyncTask.GetAwaiter().GetResult()
    $req = $ctx.Request
    $res = $ctx.Response

    try {
      $rawPath = $req.Url.AbsolutePath

      if ($rawPath -eq '/api/state') {
        if ($req.HttpMethod -eq 'GET') {
          if (Test-Path $DbFile) {
            $bytes = [System.IO.File]::ReadAllBytes($DbFile)
          } else {
            $bytes = $Utf8NoBom.GetBytes('{}')
          }
          $res.ContentType = 'application/json; charset=utf-8'
          $res.StatusCode = 200
          $res.OutputStream.Write($bytes, 0, $bytes.Length)
        }
        elseif ($req.HttpMethod -eq 'POST') {
          $reader = New-Object System.IO.StreamReader($req.InputStream, $Utf8NoBom)
          $body = $reader.ReadToEnd()
          $reader.Close()
          [System.IO.File]::WriteAllText($DbFile, $body, $Utf8NoBom)
          $ok = $Utf8NoBom.GetBytes('{"ok":true}')
          $res.ContentType = 'application/json; charset=utf-8'
          $res.StatusCode = 200
          $res.OutputStream.Write($ok, 0, $ok.Length)
        }
        else {
          $res.StatusCode = 405
        }
      }
      else {
        $rel = if ($rawPath -eq '/') { 'index.html' } else { $rawPath.TrimStart('/').Replace('/', '\') }
        $fullPath = [System.IO.Path]::GetFullPath((Join-Path $Root $rel))

        # Prevent directory traversal outside workspace root
        if (-not $fullPath.StartsWith($Root, [System.StringComparison]::OrdinalIgnoreCase)) {
          $res.StatusCode = 403
        }
        elseif (Test-Path $fullPath -PathType Leaf) {
          $ext = [System.IO.Path]::GetExtension($fullPath).ToLowerInvariant()
          $res.ContentType = if ($MimeTypes.ContainsKey($ext)) { $MimeTypes[$ext] } else { 'application/octet-stream' }
          $bytes = [System.IO.File]::ReadAllBytes($fullPath)
          $res.StatusCode = 200
          $res.OutputStream.Write($bytes, 0, $bytes.Length)
        }
        else {
          $res.StatusCode = 404
        }
      }
    } catch {
      $res.StatusCode = 500
    } finally {
      $res.OutputStream.Close()
    }
  }
} finally {
  $listener.Stop()
  $listener.Close()
}
