// Usage: swift check-avfoundation-playable.swift file.mp4 ...  (AVFoundation = QuickTime engine)
import AVFoundation
for p in CommandLine.arguments.dropFirst() {
    let a = AVURLAsset(url: URL(fileURLWithPath: p))
    let g = AVAssetImageGenerator(asset: a)
    let ok = (try? g.copyCGImage(at: CMTime(seconds: 30, preferredTimescale: 600), actualTime: nil)) != nil
    print("\((p as NSString).lastPathComponent) playable=\(a.isPlayable) decodable_frame@30s=\(ok) dur=\(CMTimeGetSeconds(a.duration))")
}
