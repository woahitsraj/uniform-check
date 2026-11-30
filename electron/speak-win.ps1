param([string]$MessageBase64, [int]$Volume, [string]$VoiceBase64, [double]$Rate = 1, [string]$StopFile, [switch]$ListVoices)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding
Add-Type -AssemblyName System.Speech
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
if ($ListVoices) {
  try {
    $voices = @($voice.GetInstalledVoices() | Where-Object Enabled | ForEach-Object {
      @{ id = $_.VoiceInfo.Name; name = $_.VoiceInfo.Name; language = $_.VoiceInfo.Culture.Name; quality = 1 }
    })
    @{ voices = $voices; recommended = $voice.Voice.Name } | ConvertTo-Json -Depth 4 -Compress
  } finally { $voice.Dispose() }
  exit
}
$name = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($VoiceBase64))
if ($name) { $voice.SelectVoice($name) }
$voice.Rate = [Math]::Round(($Rate - 1) * 10)
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumerator {}
[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator {
  void EnumAudioEndpoints(int flow, int mask, out IntPtr devices);
  void GetDefaultAudioEndpoint(int flow, int role, out IMMDevice device);
}
[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice {
  void Activate(ref Guid id, int context, IntPtr parameters, [MarshalAs(UnmanagedType.IUnknown)] out object result);
}
[ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  void RegisterControlChangeNotify(IntPtr notify);
  void UnregisterControlChangeNotify(IntPtr notify);
  void GetChannelCount(out uint count);
  void SetMasterVolumeLevel(float level, Guid context);
  void SetMasterVolumeLevelScalar(float level, Guid context);
  void GetMasterVolumeLevel(out float level);
  void GetMasterVolumeLevelScalar(out float level);
  void SetChannelVolumeLevel(uint channel, float level, Guid context);
  void SetChannelVolumeLevelScalar(uint channel, float level, Guid context);
  void GetChannelVolumeLevel(uint channel, out float level);
  void GetChannelVolumeLevelScalar(uint channel, out float level);
  void SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, Guid context);
  void GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
}
public class Speaker {
  IAudioEndpointVolume endpoint;
  public Speaker() {
    IMMDevice device;
    ((IMMDeviceEnumerator)new MMDeviceEnumerator()).GetDefaultAudioEndpoint(0, 1, out device);
    Guid id = typeof(IAudioEndpointVolume).GUID;
    object result;
    device.Activate(ref id, 23, IntPtr.Zero, out result);
    endpoint = (IAudioEndpointVolume)result;
  }
  public float Volume { get { float v; endpoint.GetMasterVolumeLevelScalar(out v); return v; }
    set { endpoint.SetMasterVolumeLevelScalar(value, Guid.Empty); } }
  public bool Muted { get { bool m; endpoint.GetMute(out m); return m; }
    set { endpoint.SetMute(value, Guid.Empty); } }
}
'@
$speaker = New-Object Speaker
$previousVolume = $speaker.Volume
$previousMute = $speaker.Muted
try {
  $speaker.Volume = $Volume / 100.0
  $speaker.Muted = $false
  $message = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($MessageBase64))
  $prompt = $voice.SpeakAsync($message)
  while (!$prompt.IsCompleted) {
    if (Test-Path -LiteralPath $StopFile) { $voice.SpeakAsyncCancelAll(); break }
    Start-Sleep -Milliseconds 50
  }
} finally {
  try { $speaker.Volume = $previousVolume } finally { $speaker.Muted = $previousMute; $voice.Dispose() }
}
