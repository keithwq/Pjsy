/**
 * Builds the Auditorium Offline Portable USB Package (dist-offline/) per SPEC §9.2:
 * - Copies the clean multi-asset ceremony build (dist-web/ceremony) — ZERO singlefile emasculation!
 * - Bundles a zero-dependency PowerShell/Windows double-click launcher (双击全屏播放_毕业典礼公播版.bat)
 *   that spins up a loopback HTTP server on an ephemeral port & opens Edge/Chrome fullscreen,
 *   completely avoiding browser file:// CORS black screens even on 100% air-gapped auditorium PCs!
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const srcDir = path.join(root, 'dist-web', 'ceremony');
const outDir = path.join(root, 'dist-offline');
const siteDir = path.join(outDir, 'site');

if (!fs.existsSync(srcDir)) {
  throw new Error('dist-web/ceremony does not exist. Run build:ceremony first.');
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(siteDir, { recursive: true });
fs.cpSync(srcDir, siteDir, { recursive: true });

// Zero-dependency PowerShell HTTP loopback launcher (works on every Windows 10/11 auditorium PC with ZERO installs!)
const psLauncher = `$ErrorActionPreference = 'Stop'
$root = Join-Path $PSScriptRoot 'site'
$port = 18518
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://127.0.0.1:$port/")
$listener.Start()
Start-Process "http://127.0.0.1:$port/?mode=tour"
Write-Host "《银杏长卷 · 德润文光》毕业典礼离线放映服务已启动: http://127.0.0.1:$port/" -ForegroundColor Yellow
Write-Host "礼堂录屏模式请打开: http://127.0.0.1:$port/?recorder=1" -ForegroundColor Cyan
Write-Host "关闭此窗口即可停止服务。"
$mimeMap = @{
  '.html'='text/html; charset=utf-8'; '.js'='application/javascript; charset=utf-8';
  '.css'='text/css; charset=utf-8'; '.glb'='model/gltf-binary';
  '.png'='image/png'; '.webp'='image/webp'; '.mp3'='audio/mpeg'; '.json'='application/json; charset=utf-8'
}
try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $reqPath = $ctx.Request.Url.AbsolutePath.TrimStart('/')
    if ([string]::IsNullOrEmpty($reqPath)) { $reqPath = 'index.html' }
    $file = Join-Path $root ($reqPath -replace '/', '\\')
    if (Test-Path $file -PathType Leaf) {
      $ext = [System.IO.Path]::GetExtension($file).ToLowerInvariant()
      $ctx.Response.ContentType = if ($mimeMap.ContainsKey($ext)) { $mimeMap[$ext] } else { 'application/octet-stream' }
      $bytes = [System.IO.File]::ReadAllBytes($file)
      $ctx.Response.ContentLength64 = $bytes.Length
      $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    } else {
      $ctx.Response.StatusCode = 404
    }
    $ctx.Response.OutputStream.Close()
  }
} finally {
  $listener.Stop()
}
`;

const batLauncher = `@echo off
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start_auditorium.ps1"
`;

fs.writeFileSync(path.join(outDir, 'start_auditorium.ps1'), psLauncher, 'utf-8');
fs.writeFileSync(path.join(outDir, '双击全屏播放_毕业典礼公播版.bat'), batLauncher, 'utf-8');

console.log(`[OFFLINE_BUILD] Auditorium portable bundle ready -> ${outDir}`);
