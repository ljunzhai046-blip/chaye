# 将 素材集/茶叶四季背景 中的原图转换为站点使用的茶类章节背景（宽 1920 的 JPG）。
# 运行：powershell -ExecutionPolicy Bypass -File tea-atlas/scripts/build-tea-backgrounds.ps1
Add-Type -AssemblyName System.Drawing

$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$src = Join-Path $root '素材集\茶叶四季背景'
$out = Join-Path $root 'tea-atlas\dist\assets\tea-backgrounds'
New-Item -ItemType Directory -Force -Path $out | Out-Null

# 文件名与 tea-spirit-data.js 中的章节 id 一致。
$map = [ordered]@{
  'green-tea'  = '绿茶背景.jpg'
  'red-tea'    = '红茶背景.png'
  'puer-tea'   = '普洱背景.png'
  'oolong-tea' = '乌龙茶背景.png'
  'white-tea'  = '白茶背景.png'
  'rock-tea'   = '岩茶背景.png'
  'yellow-tea' = '黄茶背景.png'
  'dark-tea'   = '黑茶背景.png'
  'flower-tea' = '花茶背景.png'
}

$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$params = New-Object System.Drawing.Imaging.EncoderParameters 1
$params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 85L
$maxWidth = 1920

foreach ($id in $map.Keys) {
  $file = Join-Path $src $map[$id]
  if (-not (Test-Path $file)) { throw "缺少素材：$file" }
  $img = [System.Drawing.Image]::FromFile($file)
  $w = [Math]::Min($img.Width, $maxWidth)
  $h = [int][Math]::Round($img.Height * $w / $img.Width)
  $bmp = New-Object System.Drawing.Bitmap $w, $h
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.DrawImage($img, 0, 0, $w, $h)
  $target = Join-Path $out "$id.jpg"
  $bmp.Save($target, $codec, $params)
  $g.Dispose(); $bmp.Dispose(); $img.Dispose()
  "{0,-11} {1}x{2}  {3:N0} KB" -f $id, $w, $h, ((Get-Item $target).Length / 1KB)
}
