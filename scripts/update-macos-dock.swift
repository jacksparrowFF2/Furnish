import Foundation

struct DockUpdateError: LocalizedError {
    let message: String
    var errorDescription: String? { message }
}

func updateFurnishTile() throws {
    let arguments = CommandLine.arguments
    let verify = arguments.count == 3 && arguments[2] == "--verify"
    guard arguments.count == 2 || verify else {
        throw DockUpdateError(message: "用法：swift scripts/update-macos-dock.swift <Furnish.app 路径>")
    }

    let app = URL(fileURLWithPath: arguments[1], isDirectory: true).resolvingSymlinksInPath()
    let identifier = "local.furnish.desktop"
    guard Bundle(url: app)?.bundleIdentifier == identifier,
          FileManager.default.isExecutableFile(atPath: app.appendingPathComponent("Contents/MacOS/Electron").path) else {
        throw DockUpdateError(message: "无法识别 Furnish 应用包：\(app.path)")
    }

    guard let dock = UserDefaults(suiteName: "com.apple.dock"),
          var tiles = dock.array(forKey: "persistent-apps") as? [[String: Any]],
          let index = tiles.firstIndex(where: {
              ($0["tile-data"] as? [String: Any])?["bundle-identifier"] as? String == identifier
          }),
          var tile = tiles[index]["tile-data"] as? [String: Any] else {
        throw DockUpdateError(message: "Dock 中没有固定的 Furnish 入口")
    }

    let target = app.absoluteString
    let current = (tile["file-data"] as? [String: Any])?["_CFURLString"] as? String
    if current == target, let bookmark = tile["book"] as? Data {
        var stale = false
        if let resolved = try? URL(resolvingBookmarkData: bookmark, options: [.withoutUI], relativeTo: nil, bookmarkDataIsStale: &stale),
           !stale, resolved.resolvingSymlinksInPath().path == app.path {
            print("Dock 已指向：\(app.path)")
            return
        }
    }

    if verify { throw DockUpdateError(message: "Dock 路径或书签未指向正式安装包") }
    tile["file-data"] = ["_CFURLString": target, "_CFURLStringType": 15]
    tile["book"] = try app.bookmarkData(options: [.suitableForBookmarkFile])
    tile.removeValue(forKey: "file-mod-date")
    tile.removeValue(forKey: "parent-mod-date")
    tiles[index]["tile-data"] = tile
    dock.set(tiles, forKey: "persistent-apps")
    guard dock.synchronize() else {
        throw DockUpdateError(message: "无法保存 Dock 设置")
    }

    let reload = Process()
    reload.executableURL = URL(fileURLWithPath: "/usr/bin/killall")
    reload.arguments = ["Dock"]
    try reload.run()
    reload.waitUntilExit()
    guard reload.terminationStatus == 0 else {
        throw DockUpdateError(message: "已写入 Dock 设置，重新登录后生效")
    }
    print("Dock 已更新：\(app.path)")
}

do {
    try updateFurnishTile()
} catch {
    FileHandle.standardError.write(Data((error.localizedDescription + "\n").utf8))
    exit(1)
}
