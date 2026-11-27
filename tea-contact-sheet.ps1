param([Parameter(Mandatory = $true)][string] $OutputPath)

Add-Type -AssemblyName System.Drawing
$teaDirectory = 'D:\dm\chaye\素材集\茶魂人物卡'
$families = @('绿茶', '红茶', '普洱茶', '乌龙茶')
$cardWidth = 210
$cardHeight = 465
$gap = 14
$canvasWidth = 6 * $cardWidth + 7 * $gap
$canvasHeight = 4 * $cardHeight + 5 * $gap
$board = [System.Drawing.Bitmap]::new($canvasWidth, $canvasHeight)
$drawing = [System.Drawing.Graphics]::FromImage($board)
$drawing.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$drawing.Clear([System.Drawing.ColorTranslator]::FromHtml('#eee9df'))

try {
  for ($row = 0; $row -lt $families.Count; $row++) {
    $folder = Join-Path $teaDirectory $families[$row]
    $files = @(Get-ChildItem -LiteralPath $folder -File -Filter '*.png' | Sort-Object Name)
    if ($files.Count -ne 6) { throw "Expected 6 cards in $folder, found $($files.Count)" }
    for ($column = 0; $column -lt $files.Count; $column++) {
      $card = [System.Drawing.Image]::FromFile($files[$column].FullName)
      try {
        $scale = [Math]::Min($cardWidth / $card.Width, $cardHeight / $card.Height)
        $width = [int]($card.Width * $scale)
        $height = [int]($card.Height * $scale)
        $left = $gap + $column * ($cardWidth + $gap) + [int](($cardWidth - $width) / 2)
        $top = $gap + $row * ($cardHeight + $gap)
        $drawing.DrawImage($card, $left, $top, $width, $height)
        Write-Output "$($families[$row]) / $($files[$column].BaseName) $($card.Width) x $($card.Height)"
      } finally { $card.Dispose() }
    }
  }
  $board.Save($OutputPath, [System.Drawing.Imaging.ImageFormat]::Jpeg)
} finally {
  $drawing.Dispose()
  $board.Dispose()
}
