// One archived raster at a time. Vision runs on this Mac.
import Foundation
import Vision

let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.recognitionLanguages = ["zh-Hans", "en-US"]
request.usesLanguageCorrection = false
let source = URL(fileURLWithPath: CommandLine.arguments[1])
try VNImageRequestHandler(url: source, options: [:]).perform([request])
for line in request.results ?? [] {
    if let candidate = line.topCandidates(1).first {
        print(candidate.string)
    }
}
