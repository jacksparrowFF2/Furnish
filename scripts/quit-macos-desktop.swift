import AppKit

// Ask only the instance that supplied the saved MCP snapshot to quit normally.
let args = CommandLine.arguments
guard args.count == 3, let pid = Int32(args[1]),
      let app = NSRunningApplication(processIdentifier: pid),
      app.bundleIdentifier == "local.furnish.desktop",
      app.bundleURL?.resolvingSymlinksInPath().path == args[2],
      app.terminate() else {
    FileHandle.standardError.write(Data("无法请求原正式实例正常退出，保留当前安装。\n".utf8))
    exit(1)
}
