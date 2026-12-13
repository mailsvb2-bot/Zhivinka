import XCTest

final class OfflineTests: XCTestCase {
    func testBundledGameAndSketchbook() {
        let app = XCUIApplication()
        app.launch()
        let web = app.webViews.firstMatch
        XCTAssertTrue(web.waitForExistence(timeout: 25))
        let draw = web.buttons["Нарисовать"].firstMatch
        XCTAssertTrue(draw.waitForExistence(timeout: 35))
        if !draw.isHittable { web.swipeUp() }
        draw.tap()
        let finish = web.buttons["Оживить!"].firstMatch
        XCTAssertTrue(finish.waitForExistence(timeout: 10))
        if !finish.isHittable { web.swipeUp() }
        finish.tap()
        XCTAssertTrue(web.staticTexts["Нарисуй что-нибудь покрупнее"].firstMatch.waitForExistence(timeout: 10))
    }
}
