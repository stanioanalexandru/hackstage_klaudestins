// Ce se vede și ce se aude, cu clasificatoarele din macOS: totul pe laptop, nimic pe internet.
// scena imagini f1.jpg f2.jpg ...  → {"f1.jpg": {"sky": 0.9, ...}}
// scena sunet f.wav                → [{"t": 0.0, "l": {"crowd": 0.8, ...}}]
import Foundation
import SoundAnalysis
import Vision

func doua(_ x: Double) -> Double { (x * 100).rounded() / 100 }

class Asculta: NSObject, SNResultsObserving {
    var r: [[String: Any]] = []
    func request(_ q: SNRequest, didProduce x: SNResult) {
        guard let c = x as? SNClassificationResult else { return }
        var l: [String: Double] = [:]
        for k in c.classifications where k.confidence > 0.05 { l[k.identifier] = doua(k.confidence) }
        r.append(["t": c.timeRange.start.seconds, "l": l])
    }
}

let a = CommandLine.arguments
var out: Any = [String: Any]()
if a[1] == "imagini" {
    var d: [String: Any] = [:]
    for f in a.dropFirst(2) {
        let q = VNClassifyImageRequest()
        guard (try? VNImageRequestHandler(url: URL(fileURLWithPath: f)).perform([q])) != nil else { continue }
        var l: [String: Double] = [:]
        for o in q.results ?? [] where o.confidence > 0.03 { l[o.identifier] = doua(Double(o.confidence)) }
        d[(f as NSString).lastPathComponent] = l
    }
    out = d
} else {
    let an = try SNAudioFileAnalyzer(url: URL(fileURLWithPath: a[2]))
    let o = Asculta()
    try an.add(try SNClassifySoundRequest(classifierIdentifier: .version1), withObserver: o)
    an.analyze()
    out = o.r
}
print(String(data: try JSONSerialization.data(withJSONObject: out), encoding: .utf8)!)
