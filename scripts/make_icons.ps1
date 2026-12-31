# Render the app icons in icons/: the app's initial on its background colour.
# A placeholder: replace the drawing with something that fits the app.
# Run from the repo root: npm run icons
Add-Type -AssemblyName System.Drawing
$out = Join-Path $PSScriptRoot "..\icons"
New-Item -ItemType Directory -Force $out | Out-Null

$bg = [System.Drawing.ColorTranslator]::FromHtml("#05070C")
$accent = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml("#F0B429"))
$letter = "L"

# $scale is the glyph's height as a share of the icon; the maskable icon uses a smaller one to stay in the safe zone.
function Make-Icon($size, $name, $scale) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = "AntiAlias"
  $g.TextRenderingHint = "AntiAliasGridFit"
  $g.Clear($bg)
  $font = New-Object System.Drawing.Font("Segoe UI Semibold", [float]($size * $scale), [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $fmt = New-Object System.Drawing.StringFormat
  $fmt.Alignment = "Center"; $fmt.LineAlignment = "Center"
  $g.DrawString($letter, $font, $accent, (New-Object System.Drawing.RectangleF(0, 0, $size, $size)), $fmt)
  $bmp.Save((Join-Path $out $name), [System.Drawing.Imaging.ImageFormat]::Png)
  $font.Dispose(); $g.Dispose(); $bmp.Dispose()
}

Make-Icon 192 "icon-192.png" 0.58
Make-Icon 512 "icon-512.png" 0.58
Make-Icon 512 "icon-maskable-512.png" 0.42
Make-Icon 180 "apple-touch-icon.png" 0.58
