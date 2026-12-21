import XCTest

final class OfflineTests: XCTestCase {
    func testBundledGameAndSketchbook() {
        let app = XCUIApplication()
        continueAfterFailure = false
        app.launch()
        let web = app.webViews.firstMatch
        XCTAssertTrue(web.waitForExistence(timeout: 25))
        let stories = web.buttons["Сказки"].firstMatch
        XCTAssertTrue(stories.waitForExistence(timeout: 35))
        if !stories.isHittable { web.swipeUp() }
        stories.tap()
        let pause = web.buttons["Пауза"].firstMatch
        XCTAssertTrue(pause.waitForExistence(timeout: 15))
        pause.tap()
        XCTAssertTrue(web.buttons["Дальше"].firstMatch.waitForExistence(timeout: 10))
        web.buttons["Ещё"].firstMatch.tap()
        XCTAssertTrue(web.buttons["Пауза"].firstMatch.waitForExistence(timeout: 10))
        web.buttons["Закрыть"].firstMatch.tap()
        let draw = web.buttons["Нарисовать"].firstMatch
        XCTAssertTrue(draw.waitForExistence(timeout: 35))
        if !draw.isHittable || draw.frame.maxY > web.frame.maxY - 64 { web.swipeUp() }
        // The bundled app sets this label only after model and input setup.
        let ready = web.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Готово без интернета")).firstMatch
        XCTAssertTrue(ready.waitForExistence(timeout: 20))
        XCTAssertTrue(draw.isHittable)
        draw.tap()
        let finish = web.buttons["Оживить!"].firstMatch
        XCTAssertTrue(finish.waitForExistence(timeout: 10))
        if !finish.isHittable { web.swipeUp() }
        finish.tap()
        XCTAssertTrue(web.staticTexts["Нарисуй что-нибудь покрупнее"].firstMatch.waitForExistence(timeout: 10))

        // Draw an actual stroke in WKWebView, then use the game's own JPEG preview.
        let pad = web.descendants(matching: .any)["Поле для рисования"].firstMatch
        XCTAssertTrue(pad.waitForExistence(timeout: 10))
        if !pad.isHittable { web.swipeDown() }
        let start = pad.coordinate(withNormalizedOffset: CGVector(dx: 0.25, dy: 0.3))
        let end = pad.coordinate(withNormalizedOffset: CGVector(dx: 0.75, dy: 0.7))
        start.press(forDuration: 0.1, thenDragTo: end)
        if !finish.isHittable { web.swipeUp() }
        finish.tap()
        let picture = web.buttons["Снимок"].firstMatch
        XCTAssertTrue(picture.waitForExistence(timeout: 20))
        picture.tap()
        XCTAssertTrue(web.links["Скачать фото"].firstMatch.waitForExistence(timeout: 15))
    }
}
