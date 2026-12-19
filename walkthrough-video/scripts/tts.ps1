Add-Type -AssemblyName System.Speech
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$spec = Get-Content (Join-Path $PSScriptRoot "narration.json") -Raw -Encoding UTF8 | ConvertFrom-Json
$outDir = Join-Path $root "public\audio"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$synth.SelectVoice($spec.voice)
$synth.Rate = [int]$spec.rate
$synth.Volume = 100

foreach ($chapter in $spec.chapters) {
  $wav = Join-Path $outDir ($chapter.id + ".wav")
  $synth.SetOutputToWaveFile($wav)
  $synth.Speak($chapter.narration)
  $synth.SetOutputToNull()
  Write-Output "generated $($chapter.id).wav"
}
$synth.Dispose()
