import SwiftUI
import WebKit

@main
struct ZhivinkaApp: App {
    var body: some Scene {
        WindowGroup { Game() }
    }
}

struct Game: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> GameController { GameController() }
    func updateUIViewController(_ controller: GameController, context: Context) {}
}

// Keep the same WebKit instance on rotation and when the iPad window is resized.
final class GameController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    private let start = Bundle.main.url(forResource: "index", withExtension: "html")!
    private var downloads: [ObjectIdentifier: URL] = [:]

    override func loadView() {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.websiteDataStore = .default()
        let game = WKWebView(frame: .zero, configuration: config)
        game.uiDelegate = self
        game.navigationDelegate = self
        game.scrollView.contentInsetAdjustmentBehavior = .never
        game.allowsBackForwardNavigationGestures = false
        view = game
        game.loadFileURL(start, allowingReadAccessTo: start)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.loadFileURL(start, allowingReadAccessTo: start)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if action.shouldPerformDownload && ["blob", "data"].contains(url.scheme ?? "")
            && action.sourceFrame.isMainFrame && webView.url?.isFileURL == true {
            decisionHandler(.download)
        } else if url.isFileURL && url.standardizedFileURL == start.standardizedFileURL
                    && action.targetFrame?.isMainFrame == true {
            decisionHandler(.allow)
        } else {
            decisionHandler(.cancel)
        }
    }

    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        let local = frame.isMainFrame && origin.protocol == "file" && webView.url?.isFileURL == true
        decisionHandler(local ? .prompt : .deny)
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        guard presentedViewController == nil else { completionHandler(); return }
        let dialog = UIAlertController(title: "Живинка", message: message, preferredStyle: .alert)
        dialog.addAction(UIAlertAction(title: "Понятно", style: .default) { _ in completionHandler() })
        present(dialog, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        guard presentedViewController == nil else { completionHandler(false); return }
        let dialog = UIAlertController(title: "Живинка", message: message, preferredStyle: .alert)
        dialog.addAction(UIAlertAction(title: "Отмена", style: .cancel) { _ in completionHandler(false) })
        dialog.addAction(UIAlertAction(title: "Продолжить", style: .default) { _ in completionHandler(true) })
        present(dialog, animated: true)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let formats = ["image/jpeg":"jpg", "image/png":"png", "image/gif":"gif",
                       "video/mp4":"mp4", "video/webm":"webm"]
        guard let ext = formats[response.mimeType ?? ""], response.expectedContentLength <= 64*1024*1024 else {
            completionHandler(nil)
            return
        }
        let url = FileManager.default.temporaryDirectory
            .appendingPathComponent("Zhivinka-"+UUID().uuidString).appendingPathExtension(ext)
        downloads[ObjectIdentifier(download)] = url
        completionHandler(url)
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let url = downloads.removeValue(forKey: ObjectIdentifier(download)) else { return }
        guard presentedViewController == nil else { try? FileManager.default.removeItem(at: url); return }
        let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY,
                                                                width: 1, height: 1)
        sheet.completionWithItemsHandler = { _, _, _, _ in try? FileManager.default.removeItem(at: url) }
        present(sheet, animated: true)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        if let url = downloads.removeValue(forKey: ObjectIdentifier(download)) {
            try? FileManager.default.removeItem(at: url)
        }
        guard presentedViewController == nil else { return }
        let dialog = UIAlertController(title: "Не удалось сохранить файл", message: "Попробуйте ещё раз.",
                                       preferredStyle: .alert)
        dialog.addAction(UIAlertAction(title: "Понятно", style: .default))
        present(dialog, animated: true)
    }
}
