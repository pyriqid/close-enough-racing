# Windows PowerShell 5.1 or pwsh. Site is the extracted game release directory.
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Site,
    [Parameter(Mandatory = $true)][string]$OutDir
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$Site = (Resolve-Path -LiteralPath $Site).Path
$OutDir = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutDir)
$bundle = Join-Path $OutDir 'Crumbdown'
$zip = Join-Path $OutDir 'Crumbdown-Windows.zip'
if ((Test-Path -LiteralPath $bundle) -or (Test-Path -LiteralPath $zip)) {
    throw "Choose a fresh output directory to preserve existing builds."
}
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path -LiteralPath $compiler)) { throw 'The Windows .NET Framework 4.x compiler is required.' }
$source = Join-Path $PSScriptRoot 'Crumbdown.cs'
$manifest = [IO.File]::ReadAllText($source)
$game = Join-Path $bundle 'Game'
$null = [IO.Directory]::CreateDirectory($game)
$utf8 = [Text.UTF8Encoding]::new($false)

# Only copy assets from the two explicit manifests in the launcher.
foreach ($group in @('Files', 'Notices')) {
    $pattern = '(?s)string\[\]\s+' + $group + '\s*=\s*\{(.*?)\};'
    $items = [regex]::Matches([regex]::Match($manifest, $pattern).Groups[1].Value, '"([a-zA-Z0-9._/-]+)"')
    if (!$items.Count) { throw "Missing manifest group $group" }
    foreach ($entry in $items) {
        $relative = $entry.Groups[1].Value
        $file = Join-Path $Site $relative
        if ($group -eq 'Notices' -and !(Test-Path -LiteralPath $file)) { continue }
        if ((Get-Item -LiteralPath $file).Length -eq 0) { throw "Empty file: $relative" }
        $target = Join-Path $game $relative
        $null = [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target))
        [IO.File]::Copy($file, $target)
    }
}

# Track the actual app window even if Edge hands off to a background process.
$player = Join-Path $game 'race.html'
$html = [IO.File]::ReadAllText($player)
if (!$html.Contains('</head>') -or !$html.Contains('createUnityInstance(')) {
    throw 'Expected the released Unity browser player.'
}
$html = $html.Replace('</head>', '<script>const crumbdownWindow = new EventSource("/window");</script></head>')
$html = $html.Replace('href="./index.html"', 'href="./"').Replace('href="./"', 'href="https://pyriqid.github.io/close-enough-racing/?v=grid" target="_blank" rel="noopener noreferrer"')
$html = $html.Replace('companyName: "Close Enough"', 'companyName: "Pyramid"').Replace('productName: "Close Enough"', 'productName: "Crumbdown"')
$html = $html -replace 'Solo beta . Online rooms unavailable', 'Solo beta'
$html = $html.Replace('Reconnect to the internet and try again.', 'Extract the entire ZIP into one folder and try again.')
[IO.File]::WriteAllText($player, $html, $utf8)
foreach ($page in @('legal.html', 'terms.html', 'privacy.html')) {
    $file = Join-Path $game $page
    if (Test-Path -LiteralPath $file) {
        $body = [IO.File]::ReadAllText($file) -replace 'href="(?:\./)?index\.html(?:\?[^"]*)?"', 'href="race.html"'
        [IO.File]::WriteAllText($file, $body, $utf8)
    }
}

# ICO supports an intact PNG as its payload. Preserve the original game artwork.
$icon = Join-Path $OutDir 'Crumbdown.ico'
$png = [IO.File]::ReadAllBytes((Join-Path $game 'TemplateData\icon.png'))
if ([BitConverter]::ToString($png, 16, 8) -ne '00-00-00-80-00-00-00-80') {
    throw 'Expected a 128x128 game icon.'
}
$writer = [IO.BinaryWriter]::new([IO.File]::Open($icon, [IO.FileMode]::CreateNew))
try {
    $writer.Write([byte[]](0,0,1,0,1,0,128,128,0,0,1,0,32,0))
    $writer.Write([int]$png.Length)
    $writer.Write([int]22)
    $writer.Write($png)
} finally { $writer.Dispose() }
$exe = Join-Path $bundle 'Crumbdown.exe'
& $compiler /nologo /optimize+ /target:winexe /platform:x64 /reference:System.Windows.Forms.dll "/win32icon:$icon" "/out:$exe" $source
if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $exe)) { throw 'Windows compilation failed.' }

$readme = @'
CRUMBDOWN  /  PYRAMID
Windows portable edition  |  Solo beta

1. Use Extract All on the ZIP. Keep the entire Crumbdown folder together.
2. Double-click Crumbdown.exe. Select Drive in the garage to start.
3. Close the game window when finished. The launcher exits a few seconds later.

This edition runs the included Unity web player in a dedicated Microsoft Edge
window on 64-bit Windows with WebGL 2. It serves packaged files only to this
computer at 127.0.0.1:43865. No installer or administrator access is required.
Use guest play for local races. Online features require a connection.
This beta is unsigned. If your PC blocks it, play on the website instead.

Steer with A/D or the arrow keys. Turn and tap S or Down to drift.
Tap Space for boost. Esc pauses or goes back.

Guest progress is separate from the website. The local game profile is under
%LOCALAPPDATA%\Pyramid\Crumbdown\Edge. To remove the game, close the window
and delete the extracted folder. Deleting the separate game profile removes
local progress and settings as well.

Game and policies: https://pyriqid.github.io/close-enough-racing/?v=grid
Credits and third-party notices: Game\Credits.txt
Support: pyramidclawd@gmail.com
'@
[IO.File]::WriteAllText((Join-Path $bundle 'Read Me.txt'), ($readme -replace '\r?\n', "`r`n"), $utf8)
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::CreateFromDirectory($bundle, $zip, [IO.Compression.CompressionLevel]::Optimal, $true)
$sha = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::WriteAllText("$zip.sha256", "$sha  Crumbdown-Windows.zip`n", $utf8)
Write-Output "Crumbdown-Windows.zip $((Get-Item -LiteralPath $zip).Length) bytes  SHA256 $sha"
