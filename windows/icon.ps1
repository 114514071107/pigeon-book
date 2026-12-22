param([string]$Output)
Add-Type -AssemblyName PresentationCore,WindowsBase
[xml]$vector=Get-Content "$PSScriptRoot/../android/res/drawable/pigeon.xml" -Raw
$images=foreach($size in 16,24,32,48,64,128,256){
 $visual=New-Object Windows.Media.DrawingVisual
 $dc=$visual.RenderOpen()
 $dc.PushTransform([Windows.Media.ScaleTransform]::new($size/108,$size/108))
 foreach($p in $vector.vector.path){
  $brush=[Windows.Media.BrushConverter]::new().ConvertFromString($p.fillColor)
  $geometry=[Windows.Media.Geometry]::Parse($p.pathData)
  $dc.DrawGeometry($brush,$null,$geometry)
 }
 $dc.Pop()
 $dc.Close()
 $bmp=[Windows.Media.Imaging.RenderTargetBitmap]::new($size,$size,96,96,[Windows.Media.PixelFormats]::Pbgra32)
 $bmp.Render($visual)
 $png=[Windows.Media.Imaging.PngBitmapEncoder]::new()
 $png.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($bmp))
 $stream=[IO.MemoryStream]::new()
 $png.Save($stream)
 [pscustomobject]@{size=$size;bytes=$stream.ToArray()}
}
$w=[IO.BinaryWriter]::new([IO.File]::Create($Output))
try{
 $w.Write([uint16]0);$w.Write([uint16]1);$w.Write([uint16]$images.Count)
 $offset=6+16*$images.Count
 foreach($im in $images){
  $w.Write([byte]($im.size%256));$w.Write([byte]($im.size%256))
  $w.Write([uint16]0);$w.Write([uint16]1);$w.Write([uint16]32)
  $w.Write([int]$im.bytes.Length);$w.Write([int]$offset)
  $offset+=$im.bytes.Length
 }
 foreach($im in $images){$w.Write([byte[]]$im.bytes)}
}finally{$w.Dispose()}
