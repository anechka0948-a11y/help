$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[void][Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
[void][Windows.Globalization.Language,Windows.Foundation,ContentType=WindowsRuntime]
[void][Windows.Graphics.Imaging.BitmapDecoder,Windows.Foundation,ContentType=WindowsRuntime]
[void][Windows.Storage.Streams.IRandomAccessStream,Windows.Foundation,ContentType=WindowsRuntime]

$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Length -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1

function Wait-Operation($operation, [type]$resultType) {
    $task = $asTask.MakeGenericMethod($resultType).Invoke($null, @($operation))
    $task.GetAwaiter().GetResult()
}

$memory = [System.IO.MemoryStream]::new()
try {
    [Console]::OpenStandardInput().CopyTo($memory)
    $memory.Position = 0
    $stream = [System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($memory)
    try {
        $decoder = Wait-Operation ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
        $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new('ru'))
        if ($null -eq $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
        if ($null -eq $engine) { throw 'OCR language unavailable' }
        $transform = [Windows.Graphics.Imaging.BitmapTransform,Windows.Foundation,ContentType=WindowsRuntime]::new()
        $maxDimension = [Windows.Media.Ocr.OcrEngine]::MaxImageDimension
        $scale = [Math]::Min(1, $maxDimension / [Math]::Max($decoder.OrientedPixelWidth,$decoder.OrientedPixelHeight))
        $transform.ScaledWidth = [Math]::Max(1,[Math]::Floor($decoder.PixelWidth * $scale))
        $transform.ScaledHeight = [Math]::Max(1,[Math]::Floor($decoder.PixelHeight * $scale))
        $operation = $decoder.GetSoftwareBitmapAsync(
            [Windows.Graphics.Imaging.BitmapPixelFormat,Windows.Foundation,ContentType=WindowsRuntime]::Bgra8,
            [Windows.Graphics.Imaging.BitmapAlphaMode,Windows.Foundation,ContentType=WindowsRuntime]::Ignore,
            $transform,
            [Windows.Graphics.Imaging.ExifOrientationMode,Windows.Foundation,ContentType=WindowsRuntime]::RespectExifOrientation,
            [Windows.Graphics.Imaging.ColorManagementMode,Windows.Foundation,ContentType=WindowsRuntime]::DoNotColorManage)
        $bitmap = Wait-Operation $operation ([Windows.Graphics.Imaging.SoftwareBitmap,Windows.Foundation,ContentType=WindowsRuntime])
        try {
            $result = Wait-Operation ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult,Windows.Foundation,ContentType=WindowsRuntime])
            $text = ($result.Lines | ForEach-Object { $_.Text }) -join "`n"
            [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
            @{text=$text} | ConvertTo-Json -Compress
        } finally { $bitmap.Dispose() }
    } finally { $stream.Dispose() }
} finally { $memory.Dispose() }
