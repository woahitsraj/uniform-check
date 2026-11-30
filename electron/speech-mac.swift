import AVFoundation
import Foundation

struct Voice: Codable {
    let id: String
    let name: String
    let language: String
    let quality: Int
}

let voices = AVSpeechSynthesisVoice.speechVoices().filter { !$0.voiceTraits.contains(.isNoveltyVoice) }
let english = voices.filter { $0.language.hasPrefix("en") }
let preferred = AVSpeechSynthesisVoice(language: "en-GB")?.identifier
let recommended = english.sorted {
    if $0.quality != $1.quality { return $0.quality.rawValue > $1.quality.rawValue }
    if ($0.identifier == preferred) != ($1.identifier == preferred) { return $0.identifier == preferred }
    return $0.name < $1.name
}.first

if CommandLine.arguments.count == 2 && CommandLine.arguments[1] == "--list" {
    let result = voices.map { Voice(id: $0.identifier, name: $0.name, language: $0.language, quality: $0.quality.rawValue) }
    let data = try JSONSerialization.data(withJSONObject: [
        "voices": try JSONSerialization.jsonObject(with: JSONEncoder().encode(result)),
        "recommended": recommended?.identifier ?? ""
    ])
    FileHandle.standardOutput.write(data)
    exit(0)
}

guard CommandLine.arguments.count == 4,
      let rate = Float(CommandLine.arguments[2]), (0.7...1.3).contains(rate) else { exit(2) }
let selected = CommandLine.arguments[1]
guard let voice = selected.isEmpty ? recommended : voices.first(where: { $0.identifier == selected }) else {
    FileHandle.standardError.write(Data("This voice is no longer installed. Choose another voice.".utf8))
    exit(1)
}

final class Completion: NSObject, AVSpeechSynthesizerDelegate {
    var finished = false
    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) { finished = true }
    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) { finished = true }
}

let completion = Completion()
let synthesizer = AVSpeechSynthesizer()
synthesizer.delegate = completion
let utterance = AVSpeechUtterance(string: CommandLine.arguments[3])
utterance.voice = voice
utterance.rate = AVSpeechUtteranceDefaultSpeechRate * rate
synthesizer.speak(utterance)
while !completion.finished { RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.05)) }
