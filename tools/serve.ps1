# 星光圣诞树 · Windows 本地服务器（只在本机 localhost 上，关掉窗口就停止）
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')).TrimEnd('\') + '\'
$mime = @{
  '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript'; '.mjs' = 'text/javascript'; '.css' = 'text/css'
  '.json' = 'application/json'; '.wasm' = 'application/wasm'; '.task' = 'application/octet-stream'
  '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'; '.gif' = 'image/gif'; '.svg' = 'image/svg+xml'
  '.ico' = 'image/x-icon'; '.mp3' = 'audio/mpeg'; '.mp4' = 'video/mp4'; '.md' = 'text/plain; charset=utf-8'
}
$listener = $null; $port = 0
for ($p = 8765; $p -le 8775; $p++) {
  $l = New-Object System.Net.HttpListener
  $l.Prefixes.Add("http://localhost:$p/")
  try { $l.Start(); $listener = $l; $port = $p; break } catch { $l.Close() }
}
if (-not $listener) { Write-Host '启动失败：8765-8775 端口都被占用了'; Read-Host '按回车关闭'; exit 1 }
$url = "http://localhost:$port/"
Write-Host ''
Write-Host "  星光圣诞树已经启动：$url"
Write-Host '  请用 Chrome 或 Edge 使用。用完直接关掉这个窗口。'
Write-Host ''
Start-Process $url
try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $req = $ctx.Request; $res = $ctx.Response
    try {
      $rel = [Uri]::UnescapeDataString($req.Url.AbsolutePath)
      if ($rel.EndsWith('/')) { $rel += 'index.html' }
      $full = [IO.Path]::GetFullPath((Join-Path $root ($rel.TrimStart('/') -replace '/', '\')))
      $res.AddHeader('Cache-Control', 'no-cache')
      if (-not $full.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -or -not [IO.File]::Exists($full)) {
        $res.StatusCode = 404
        $b = [Text.Encoding]::UTF8.GetBytes('Not found')
        $res.ContentType = 'text/plain'; $res.ContentLength64 = $b.Length
        $res.OutputStream.Write($b, 0, $b.Length)
      } else {
        $type = $mime[[IO.Path]::GetExtension($full).ToLower()]
        if (-not $type) { $type = 'application/octet-stream' }
        $res.ContentType = $type
        $fs = [IO.File]::OpenRead($full)
        try {
          $res.ContentLength64 = $fs.Length
          if ($req.HttpMethod -ne 'HEAD') { $fs.CopyTo($res.OutputStream) }
        } finally { $fs.Close() }
      }
    } catch { } finally { try { $res.Close() } catch { } }
  }
} finally { $listener.Stop() }
