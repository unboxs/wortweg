import AVFoundation
import Capacitor
import Foundation
import Speech

@objc(GermanSpeechPlugin)
public class GermanSpeechPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GermanSpeechPlugin"
    public let jsName = "GermanSpeech"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]

    private let localeIdentifier = "de-DE"
    private var audioEngine: AVAudioEngine?
    private var recognitionRequest: SFSpeechAudioBufferRecognitionRequest?
    private var recognitionTask: SFSpeechRecognitionTask?
    private var pendingCall: CAPPluginCall?
    private var savedCategory: AVAudioSession.Category = .playback
    private var savedMode: AVAudioSession.Mode = .default
    private var savedOptions: AVAudioSession.CategoryOptions = []
    private var finished = false
    private var finalText = ""

    @objc func start(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            self?.begin(call)
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            call.resolve(["ok": true])
            self?.endAudioAndComplete(emptyCode: "no_speech")
        }
    }

    private func begin(_ call: CAPPluginCall) {
        if pendingCall != nil {
            complete(error: "failed")
        }

        finished = false
        finalText = ""
        pendingCall = call

        guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: localeIdentifier)) else {
            complete(error: "unavailable")
            return
        }
        guard recognizer.isAvailable else {
            complete(error: "unavailable")
            return
        }

        requestPermissions { [weak self] granted in
            guard let self = self else { return }
            if !granted {
                self.complete(error: "denied")
                return
            }
            DispatchQueue.main.async {
                self.startEngine(call: call, recognizer: recognizer)
            }
        }
    }

    private func requestPermissions(completion: @escaping (Bool) -> Void) {
        let session = AVAudioSession.sharedInstance()
        let micStatus = session.recordPermission
        if micStatus == .undetermined {
            session.requestRecordPermission { micGranted in
                if !micGranted {
                    completion(false)
                    return
                }
                self.requestSpeechPermission(completion: completion)
            }
        } else if micStatus == .denied {
            completion(false)
        } else {
            requestSpeechPermission(completion: completion)
        }
    }

    private func requestSpeechPermission(completion: @escaping (Bool) -> Void) {
        switch SFSpeechRecognizer.authorizationStatus() {
        case .authorized:
            completion(true)
        case .notDetermined:
            SFSpeechRecognizer.requestAuthorization { status in
                completion(status == .authorized)
            }
        default:
            completion(false)
        }
    }

    private func startEngine(call: CAPPluginCall, recognizer: SFSpeechRecognizer) {
        guard pendingCall === call, !finished else { return }

        let session = AVAudioSession.sharedInstance()
        savedCategory = session.category
        savedMode = session.mode
        savedOptions = session.categoryOptions

        do {
            // 跟读前刚播完示范音频。切到播放并录音，避免 iOS 把输入静音。
            try session.setCategory(.playAndRecord, mode: .measurement, options: [.defaultToSpeaker, .allowBluetooth])
            try session.setActive(true)
        } catch {
            complete(error: "failed")
            return
        }

        let engine = AVAudioEngine()
        let request = SFSpeechAudioBufferRecognitionRequest()
        request.shouldReportPartialResults = true
        // 不强制端上识别：德语模型未必已下载，强制会导致识别直接失败。

        let input = engine.inputNode
        let format = input.outputFormat(forBus: 0)
        guard format.sampleRate > 0 else {
            restoreAudioSession()
            complete(error: "failed")
            return
        }
        input.installTap(onBus: 0, bufferSize: 2048, format: format) { [weak self] buffer, _ in
            self?.recognitionRequest?.append(buffer)
        }

        engine.prepare()
        do {
            try engine.start()
        } catch {
            input.removeTap(onBus: 0)
            restoreAudioSession()
            complete(error: "failed")
            return
        }

        audioEngine = engine
        recognitionRequest = request

        recognitionTask = recognizer.recognitionTask(with: request) { [weak self] result, error in
            DispatchQueue.main.async {
                guard let self = self, !self.finished else { return }
                if let result = result {
                    self.finalText = result.bestTranscription.formattedString
                }
                if result?.isFinal == true {
                    self.complete(error: self.finalText.isEmpty ? "no_speech" : nil)
                    return
                }
                if error != nil {
                    self.complete(error: self.finalText.isEmpty ? "failed" : nil)
                }
            }
        }

        DispatchQueue.main.asyncAfter(deadline: .now() + 12) { [weak self] in
            self?.endAudioAndComplete(emptyCode: "no_speech")
        }
    }

    private func endAudioAndComplete(emptyCode: String) {
        guard !finished else { return }
        recognitionRequest?.endAudio()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { [weak self] in
            guard let self = self, !self.finished else { return }
            self.complete(error: self.finalText.isEmpty ? emptyCode : nil)
        }
    }

    private func complete(error: String?) {
        guard !finished else { return }
        finished = true

        if let engine = audioEngine {
            engine.inputNode.removeTap(onBus: 0)
            engine.stop()
        }
        recognitionTask?.cancel()
        recognitionTask = nil
        recognitionRequest = nil
        audioEngine = nil
        restoreAudioSession()

        let call = pendingCall
        pendingCall = nil
        guard let call = call else { return }

        if let code = error, finalText.isEmpty {
            let message: String
            switch code {
            case "no_speech":
                message = "没有听到内容。再听一遍跟着读。"
            case "denied":
                message = "需要麦克风和语音识别权限才能跟读。请在系统设置里开启。"
            case "unavailable":
                message = "这台设备不支持德语系统语音识别。"
            default:
                message = "这次识别没成功。再听一遍，然后跟着读。"
            }
            call.reject(message, code)
            return
        }

        call.resolve(["transcript": finalText])
    }

    /// 识别结束后把音频会话恢复成播放，否则下一次示范音频可能没声音。
    private func restoreAudioSession() {
        let session = AVAudioSession.sharedInstance()
        do {
            try session.setActive(false, options: .notifyOthersOnDeactivation)
            try session.setCategory(savedCategory, mode: savedMode, options: savedOptions)
            try session.setActive(true)
        } catch {
            // 恢复失败不影响识别结果。
        }
    }

    deinit {
        audioEngine?.inputNode.removeTap(onBus: 0)
        audioEngine?.stop()
    }
}
