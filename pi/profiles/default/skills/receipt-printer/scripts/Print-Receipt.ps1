#Requires -Version 7.0
[CmdletBinding(DefaultParameterSetName = 'Text')]
param(
    [Parameter(Mandatory, ParameterSetName = 'Text')]
    [string] $TextPath,

    [Parameter(Mandatory, ParameterSetName = 'Image')]
    [string] $ImagePath
)

$ErrorActionPreference = 'Stop'

function Get-Cla58Interface {
    $class = '{28d78fad-5a12-11d1-ae5b-0000f803a8c2}'
    $interfaces = pnputil /enum-interfaces /enabled /class $class
    if ($LASTEXITCODE -ne 0) { throw "pnputil could not enumerate USB print interfaces (exit $LASTEXITCODE)." }

    # Match the device path, independent of Windows' display language.
    $pattern = '\\\\\?\\USB#VID_6868&PID_0200#[^#\s]+#' + [regex]::Escape($class)
    $paths = @([regex]::Matches(($interfaces -join "`n"), $pattern, 'IgnoreCase') |
        ForEach-Object Value | Sort-Object -Unique)
    if ($paths.Count -eq 0) { throw 'No enabled CLA58 USB interface found. Check power and the USB data cable.' }
    if ($paths.Count -gt 1) { throw 'Multiple CLA58 printers found. Disconnect the ones you do not want to print to.' }
    $paths[0]
}

function New-TextReceipt([string] $Path) {
    $title = [Drawing.Font]::new('Arial', 30, 'Bold', 'Pixel')
    $heading = [Drawing.Font]::new('Arial', 21, 'Bold', 'Pixel')
    $body = [Drawing.Font]::new('Arial', 19, 'Regular', 'Pixel')
    $center = [Drawing.StringFormat]::new()
    $center.Alignment = 'Center'
    $normal = [Drawing.StringFormat]::new()
    $probe = [Drawing.Bitmap]::new($width, 1)
    $measure = [Drawing.Graphics]::FromImage($probe)
    $ink = [Drawing.Brushes]::Black
    $rule = [Drawing.Pens]::Black
    $layout = @()
    $y = 8
    try {
        foreach ($line in [IO.File]::ReadLines((Convert-Path -LiteralPath $Path), [Text.Encoding]::UTF8)) {
            if (-not $line.Trim()) { $y += 11; continue }

            $label = $line
            $font = $body
            $format = $normal
            $x = 10
            $box = $false
            $checked = $false
            $divider = $false
            if ($line -match '^# (.+)$') {
                $label = $Matches[1]; $font = $title; $format = $center
            } elseif ($line -match '^## (.+)$') {
                $label = $Matches[1]; $font = $heading; $divider = $true
                $y += 9
            } elseif ($line -match '^\s*-\s+\[([ x])\]\s+(.+)$') {
                $label = $Matches[2]; $box = $true; $checked = $Matches[1] -eq 'x'; $x = 35
            }
            $lineWidth = $width - $x - 10
            $lineHeight = [Math]::Ceiling($measure.MeasureString($label, $font, $lineWidth, $format).Height) + 2
            $rect = [Drawing.RectangleF]::new($x, $y, $lineWidth, $lineHeight)
            $layout += @{ Text = $label; Font = $font; Format = $format; Rect = $rect
                Box = $box; Checked = $checked; Divider = $divider }
            $y += $lineHeight + 4
        }

        $bitmap = [Drawing.Bitmap]::new($width, $y + 8)
        $graphics = [Drawing.Graphics]::FromImage($bitmap)
        try {
            $graphics.Clear([Drawing.Color]::White)
            $graphics.TextRenderingHint = 'SingleBitPerPixelGridFit'
            foreach ($row in $layout) {
                $top = [int] $row.Rect.Y
                if ($row.Divider) { $graphics.DrawLine($rule, 10, ($top - 5), ($width - 11), ($top - 5)) }
                if ($row.Box) {
                    $graphics.DrawRectangle($rule, 11, ($top + 4), 15, 15)
                    if ($row.Checked) {
                        $graphics.DrawLine($rule, 14, ($top + 7), 23, ($top + 16))
                        $graphics.DrawLine($rule, 23, ($top + 7), 14, ($top + 16))
                    }
                }
                $graphics.DrawString($row.Text, $row.Font, $ink, $row.Rect, $row.Format)
            }
            $graphics.Flush()
            $bitmap
        } finally { $graphics.Dispose() }
    } finally {
        $measure.Dispose(); $probe.Dispose(); $title.Dispose(); $heading.Dispose(); $body.Dispose()
        $center.Dispose(); $normal.Dispose()
    }
}

function New-ImageReceipt([string] $Path) {
    $image = [Drawing.Image]::FromFile((Convert-Path -LiteralPath $Path))
    try {
        $w = [Math]::Min($image.Width, $width)
        $h = [Math]::Max(1, [int] [Math]::Round($image.Height * ($w / $image.Width)))
        $bitmap = [Drawing.Bitmap]::new($width, $h)
        $graphics = [Drawing.Graphics]::FromImage($bitmap)
        try {
            $graphics.Clear([Drawing.Color]::White)
            $graphics.InterpolationMode = 'HighQualityBicubic'
            $dest = [Drawing.Rectangle]::new([int] [Math]::Floor(($width - $w) / 2), 0, $w, $h)
            $graphics.DrawImage($image, $dest)
            $graphics.Flush()
            $bitmap
        } finally { $graphics.Dispose() }
    } finally { $image.Dispose() }
}

function Send-Receipt([string] $Device, [Drawing.Bitmap] $Bitmap) {
    if (-not ('Cla58ReceiptUsb' -as [type])) {
        Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;

public static class Cla58ReceiptUsb {
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern SafeFileHandle CreateFileW(string path, uint access, uint share,
        IntPtr security, uint disposition, uint flags, IntPtr template);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool WriteFile(SafeFileHandle handle, byte[] data, uint length,
        out uint written, IntPtr overlapped);

    public static uint Send(string path, byte[][] packets) {
        using (var handle = CreateFileW(path, 0x40000000, 3, IntPtr.Zero, 3, 0, IntPtr.Zero)) {
            if (handle.IsInvalid) throw new Win32Exception(Marshal.GetLastWin32Error());
            uint total = 0;
            foreach (var packet in packets) {
                if (!WriteFile(handle, packet, (uint)packet.Length, out uint written, IntPtr.Zero))
                    throw new Win32Exception(Marshal.GetLastWin32Error());
                total += written;
                if (written != packet.Length)
                    throw new InvalidOperationException("Incomplete USB write after " + total + " bytes.");
            }
            return total;
        }
    }
}
'@
    }

    $packets = [Collections.Generic.List[byte[]]]::new()
    $packets.Add([byte[]] (27, 64)) # ESC @: initialize
    $stride = $Bitmap.Width -shr 3
    for ($top = 0; $top -lt $Bitmap.Height; $top += 128) {
        $rows = [Math]::Min(128, $Bitmap.Height - $top)
        $packet = [byte[]]::new(8 + $stride * $rows)
        [byte[]] $header = 29, 118, 48, 0, $stride, 0, $rows, 0 # GS v 0: raster stripe
        [Array]::Copy($header, $packet, 8)
        for ($dy = 0; $dy -lt $rows; $dy++) {
            for ($x = 0; $x -lt $Bitmap.Width; $x++) {
                $pixel = $Bitmap.GetPixel($x, $top + $dy)
                if ((77 * $pixel.R + 150 * $pixel.G + 29 * $pixel.B) -lt 32768) {
                    $index = 8 + $dy * $stride + ($x -shr 3)
                    $packet[$index] = $packet[$index] -bor (128 -shr ($x -band 7))
                }
            }
        }
        $packets.Add($packet)
    }
    $packets.Add([byte[]] (10, 10, 10, 10, 10)) # Leave room to tear
    [Cla58ReceiptUsb]::Send($Device, $packets.ToArray())
}

$device = Get-Cla58Interface
Add-Type -AssemblyName System.Drawing
$width = 384
$receipt = if ($PSCmdlet.ParameterSetName -eq 'Text') { New-TextReceipt $TextPath } else { New-ImageReceipt $ImagePath }
try {
    $sent = Send-Receipt $device $receipt
    "Sent $sent bytes to the CLA58 over USB."
} finally { $receipt.Dispose() }
