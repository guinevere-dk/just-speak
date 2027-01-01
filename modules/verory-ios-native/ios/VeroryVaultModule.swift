import AVFAudio
import Darwin
import ExpoModulesCore
import Foundation

public class VeroryVaultModule: Module {
  private let queue = DispatchQueue(label: "com.maeilopic.app.vault")
  private var foreground = true
  private let registryName = "verory_local_vaults_v1.db"
  private let markerName = "verory_local_vaults_v1.marker.json"

  private struct Allocation {
    let url: URL?
    var state: String
  }

  private final class ActiveRecording {
    let ownerId: String
    let fileURL: URL
    let identity: String
    let recorder: AVAudioRecorder
    var elapsedMillis: Double = 0
    var startedAt: TimeInterval
    var paused = false
    var failed = false

    init(ownerId: String, fileURL: URL, identity: String, recorder: AVAudioRecorder, startedAt: TimeInterval) {
      self.ownerId = ownerId
      self.fileURL = fileURL
      self.identity = identity
      self.recorder = recorder
      self.startedAt = startedAt
    }
  }

  private var allocations: [String: Allocation] = [:]
  private var active: ActiveRecording?
  private var interruptionObserver: NSObjectProtocol?

  private struct VaultError: Error {
    let code: String
  }

  private static func matchesRegex(_ text: String, pattern: String) -> Bool {
    guard let regex = try? NSRegularExpression(pattern: pattern) else { return false }
    let range = NSRange(location: 0, length: text.utf16.count)
    return regex.firstMatch(in: text, options: [], range: range) != nil
  }

  private func run(_ promise: Promise, _ action: @escaping () throws -> Any?) {
    queue.async {
      do {
        promise.resolve(try action())
      } catch let err as VaultError {
        promise.reject(err.code, err.code)
      } catch {
        let nsErr = error as NSError
        let rawDomain = nsErr.domain.uppercased().replacingOccurrences(of: "[^A-Z0-9]", with: "_", options: .regularExpression)
        let prefix = rawDomain.isEmpty ? "OS" : String(rawDomain.prefix(24))
        let code = "VAULT_NATIVE_\(prefix)_\(nsErr.code)"
        promise.reject(code, code)
      }
    }
  }

  private func libraryBase() throws -> URL {
    guard let url = FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask).first else {
      throw VaultError(code: "VAULT_STORAGE_ROOT_UNSAFE")
    }
    if !FileManager.default.fileExists(atPath: url.path) {
      try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
    }
    return try canonicalURL(url)
  }

  private func documentsBase() throws -> URL {
    guard let url = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else {
      throw VaultError(code: "VAULT_STORAGE_ROOT_UNSAFE")
    }
    return try canonicalURL(url)
  }

  private func realpathString(_ path: String) -> String? {
    guard let resolved = Darwin.realpath(path, nil) else { return nil }
    defer { Darwin.free(resolved) }
    return String(cString: resolved)
  }

  private func canonicalURL(_ url: URL) throws -> URL {
    let standardized = url.standardizedFileURL
    if let real = realpathString(standardized.path) {
      return URL(fileURLWithPath: real)
    }
    let parent = standardized.deletingLastPathComponent()
    if let realParent = realpathString(parent.path) {
      return URL(fileURLWithPath: realParent).appendingPathComponent(standardized.lastPathComponent)
    }
    return standardized.resolvingSymlinksInPath()
  }

  private func isContained(root: URL, child: URL) -> Bool {
    let rootPrefix = root.path.hasSuffix("/") ? root.path : root.path + "/"
    return child.path.hasPrefix(rootPrefix)
  }

  private func lstatPath(_ path: String) throws -> Darwin.stat? {
    var info = Darwin.stat()
    if Darwin.lstat(path, &info) == 0 {
      return info
    }
    let err = errno
    if err == ENOENT {
      return nil
    }
    throw VaultError(code: "VAULT_STORAGE_ROOT_UNSAFE")
  }

  private func statPath(_ path: String) throws -> Darwin.stat {
    let fd = Darwin.open(path, O_RDONLY | O_CLOEXEC)
    guard fd >= 0 else {
      throw VaultError(code: "VAULT_STORAGE_PATH_UNSAFE")
    }
    var info = Darwin.stat()
    let ok = Darwin.fstat(fd, &info) == 0
    let err = ok ? 0 : errno
    _ = Darwin.close(fd)
    if ok && err == 0 {
      return info
    }
    throw VaultError(code: "VAULT_STORAGE_PATH_UNSAFE")
  }

  private func syncDirectory(_ dir: URL) throws {
    guard let expected = try lstatPath(dir.path),
          (expected.st_mode & S_IFMT) == S_IFDIR else {
      throw VaultError(code: "VAULT_STORAGE_ROOT_UNSAFE")
    }
    let fd = Darwin.open(dir.path, O_RDONLY | O_NOFOLLOW | O_CLOEXEC)
    guard fd >= 0 else { throw VaultError(code: "VAULT_STORAGE_ROOT_UNSAFE") }
    defer { _ = Darwin.close(fd) }
    var opened = stat()
    guard Darwin.fstat(fd, &opened) == 0,
          (opened.st_mode & S_IFMT) == S_IFDIR,
          opened.st_dev == expected.st_dev,
          opened.st_ino == expected.st_ino else {
      throw VaultError(code: "VAULT_STORAGE_ROOT_UNSAFE")
    }
    _ = Darwin.fsync(fd)
  }

  private func existingDirectory(parent: URL, name: String) throws -> URL? {
    let trusted = try canonicalURL(parent)
    guard let parentStat = try lstatPath(trusted.path),
          (parentStat.st_mode & S_IFMT) == S_IFDIR else {
      return nil
    }
    let child = trusted.appendingPathComponent(name, isDirectory: true)
    guard let childStat = try lstatPath(child.path) else {
      return nil
    }
    guard (childStat.st_mode & S_IFMT) == S_IFDIR,
          try canonicalURL(child).path == child.path else {
      throw VaultError(code: "VAULT_STORAGE_ROOT_UNSAFE")
    }
    return child
  }

  private func ensureDirectory(parent: URL, name: String, excludeFromBackup: Bool) throws -> URL {
    let trusted = try canonicalURL(parent)
    let child = trusted.appendingPathComponent(name, isDirectory: true)
    if (try lstatPath(child.path)) == nil {
      try FileManager.default.createDirectory(at: child, withIntermediateDirectories: false)
      try syncDirectory(trusted)
    }
    guard let childStat = try lstatPath(child.path),
          (childStat.st_mode & S_IFMT) == S_IFDIR,
          try canonicalURL(child).path == child.path else {
      throw VaultError(code: "VAULT_STORAGE_ROOT_UNSAFE")
    }
    if excludeFromBackup {
      var mutable = child
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try mutable.setResourceValues(values)
    }
    return child
  }

  private func registryRoot() throws -> URL {
    return try ensureDirectory(parent: libraryBase(), name: "verory_local_vaults", excludeFromBackup: true)
  }

  private func audioRoot() throws -> URL {
    return try ensureDirectory(parent: documentsBase(), name: "Audio", excludeFromBackup: false)
  }

  private func audioIdentityRoots() throws -> [URL] {
    let docs = try documentsBase()
    var roots: [URL] = []
    if let audio = try existingDirectory(parent: docs, name: "Audio") { roots.append(audio) }
    if let legacy = try existingDirectory(parent: docs, name: "just_speak_recordings") { roots.append(legacy) }
    return roots
  }

  private func safeStoreFile(_ file: URL) throws {
    guard let info = try lstatPath(file.path) else { return }
    guard (info.st_mode & S_IFMT) == S_IFREG,
          info.st_nlink == 1,
          try canonicalURL(file).path == file.path else {
      throw VaultError(code: "VAULT_STORAGE_PATH_UNSAFE")
    }
  }

  private func validateStore(_ root: URL) throws {
    for suffix in ["", "-wal", "-shm", "-journal"] {
      try safeStoreFile(root.appendingPathComponent(registryName + suffix))
    }
    let marker = root.appendingPathComponent(markerName)
    let db = root.appendingPathComponent(registryName)
    try safeStoreFile(marker)
    if FileManager.default.fileExists(atPath: marker.path) && !FileManager.default.fileExists(atPath: db.path) {
      throw VaultError(code: "VAULT_REGISTRY_MISSING_OR_INTERRUPTED")
    }
  }

  private func readMarkerInternal(_ root: URL) throws -> String? {
    let file = root.appendingPathComponent(markerName)
    try safeStoreFile(file)
    guard let info = try lstatPath(file.path) else { return nil }
    guard info.st_size >= 0 && info.st_size <= 512 else {
      throw VaultError(code: "VAULT_MARKER_INVALID")
    }
    let fd = Darwin.open(file.path, O_RDONLY | O_NOFOLLOW)
    guard fd >= 0 else { throw VaultError(code: "VAULT_MARKER_INVALID") }
    defer { _ = Darwin.close(fd) }
    var buffer = Data(count: Int(info.st_size))
    let readCount: Int = buffer.withUnsafeMutableBytes { ptr in
      guard let base = ptr.baseAddress else { return 0 }
      return Darwin.read(fd, base, Int(info.st_size))
    }
    guard readCount == Int(info.st_size),
          let parsed = try? JSONSerialization.jsonObject(with: buffer) as? [String: Any],
          parsed.count == 1,
          let id = parsed["installationId"] as? String,
          Self.matchesRegex(id, pattern: "^[a-zA-Z0-9_-]{1,128}$") else {
      throw VaultError(code: "VAULT_MARKER_INVALID")
    }
    return id
  }

  private func uriFile(_ uriString: String) throws -> URL {
    guard let components = URLComponents(string: uriString),
          components.scheme == "file",
          (components.host ?? "").isEmpty,
          components.query == nil,
          components.fragment == nil,
          let url = URL(string: uriString),
          url.isFileURL,
          url.path.hasPrefix("/") else {
      throw VaultError(code: "VAULT_AUDIO_PATH_UNSAFE")
    }
    return url
  }

  private struct InspectedAudio {
    let url: URL
    let identity: String
    let recorded: Bool
  }

  private func rebaseContainerAudioURL(_ url: URL) throws -> URL {
    let path = url.path
    // Rebase historical sandbox container UUIDs (rotated across TestFlight/App Store updates)
    // to the active Documents directory while rejecting any traversal.
    let pattern = "^(?:/private)?/var/mobile/Containers/Data/Application/[0-9A-Fa-f-]+/Documents/(Audio|just_speak_recordings)/([^/]+)$|^/Users/[^/]+/Library/Developer/CoreSimulator/Devices/[^/]+/data/Containers/Data/Application/[0-9A-Fa-f-]+/Documents/(Audio|just_speak_recordings)/([^/]+)$"
    guard let regex = try? NSRegularExpression(pattern: pattern) else { return url }
    let range = NSRange(location: 0, length: path.utf16.count)
    guard let match = regex.firstMatch(in: path, options: [], range: range) else { return url }
    let ns = path as NSString
    let dirName: String
    let fileName: String
    if match.range(at: 1).location != NSNotFound && match.range(at: 2).location != NSNotFound {
      dirName = ns.substring(with: match.range(at: 1))
      fileName = ns.substring(with: match.range(at: 2))
    } else if match.range(at: 3).location != NSNotFound && match.range(at: 4).location != NSNotFound {
      dirName = ns.substring(with: match.range(at: 3))
      fileName = ns.substring(with: match.range(at: 4))
    } else {
      return url
    }
    guard !fileName.isEmpty, fileName != ".", fileName != "..", !fileName.contains("..") else {
      throw VaultError(code: "VAULT_AUDIO_PATH_UNSAFE")
    }
    return try documentsBase().appendingPathComponent(dirName, isDirectory: true).appendingPathComponent(fileName)
  }

  private func inspectAudio(_ uriString: String) throws -> InspectedAudio {
    let roots = try audioIdentityRoots()
    let rawRequested = try uriFile(uriString)
    let requested = try rebaseContainerAudioURL(rawRequested)
    let leaf = try lstatPath(requested.path)
    if leaf == nil {
      let parent = try canonicalURL(requested.deletingLastPathComponent())
      guard let parentStat = try lstatPath(parent.path),
            (parentStat.st_mode & S_IFMT) == S_IFDIR,
            roots.contains(where: { parent.path == $0.path || isContained(root: $0, child: parent) }) else {
        throw VaultError(code: "VAULT_AUDIO_PATH_UNSAFE")
      }
      let missing = parent.appendingPathComponent(requested.lastPathComponent)
      guard roots.contains(where: { isContained(root: $0, child: missing) }) else {
        throw VaultError(code: "VAULT_AUDIO_PATH_UNSAFE")
      }
      return InspectedAudio(url: missing, identity: "absent:\(missing.path)", recorded: false)
    }
    let resolved = try canonicalURL(requested)
    guard roots.contains(where: { isContained(root: $0, child: resolved) }) else {
      throw VaultError(code: "VAULT_AUDIO_PATH_UNSAFE")
    }
    let info = try statPath(resolved.path)
    guard (info.st_mode & S_IFMT) == S_IFREG else {
      throw VaultError(code: "VAULT_AUDIO_NOT_FILE")
    }
    return InspectedAudio(url: resolved, identity: "inode:\(info.st_dev):\(info.st_ino)", recorded: true)
  }

  private func validateOwner(_ ownerId: String) throws {
    if !Self.matchesRegex(ownerId, pattern: "^[a-zA-Z0-9_-]{1,128}$") {
      throw VaultError(code: "VAULT_RECORDER_OWNER_INVALID")
    }
  }

  private func hasMicPermission() -> Bool {
    if #available(iOS 17.0, *) {
      return AVAudioApplication.shared.recordPermission == .granted
    }
    return AVAudioSession.sharedInstance().recordPermission == .granted
  }

  private func configureRecordingSession() throws {
    let session = AVAudioSession.sharedInstance()
    var options: AVAudioSession.CategoryOptions = [.defaultToSpeaker]
    #if compiler(>=6.2)
    options.insert(.allowBluetoothHFP)
    #else
    options.insert(.allowBluetooth)
    #endif
    do {
      try session.setCategory(.playAndRecord, mode: .default, options: options)
    } catch {
      try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker])
    }
    try session.setActive(true)
  }

  private func restorePlaybackSession() {
    let session = AVAudioSession.sharedInstance()
    try? session.setCategory(.playback, mode: .default, options: [])
    try? session.setActive(false, options: .notifyOthersOnDeactivation)
  }

  private func owned(_ ownerId: String) throws -> ActiveRecording {
    try validateOwner(ownerId)
    guard let record = active else { throw VaultError(code: "VAULT_NO_ACTIVE_RECORDER") }
    guard record.ownerId == ownerId else { throw VaultError(code: "VAULT_RECORDER_OWNER_MISMATCH") }
    return record
  }

  private func currentDurationMillis(_ record: ActiveRecording) -> Double {
    let running = record.paused ? 0 : max(0, ProcessInfo.processInfo.systemUptime - record.startedAt) * 1000.0
    return record.elapsedMillis + running
  }

  private func statusPayload(_ record: ActiveRecording) -> [String: Any] {
    var payload: [String: Any] = [
      "durationMillis": currentDurationMillis(record),
      "isRecording": !record.paused && !record.failed,
      "canRecord": !record.failed && foreground,
      "hasError": record.failed,
    ]
    if !record.failed && !record.paused {
      record.recorder.updateMeters()
      payload["metering"] = Double(record.recorder.averagePower(forChannel: 0))
    }
    return payload
  }

  private func release(_ record: ActiveRecording) -> Bool {
    var success = !record.failed
    record.recorder.stop()
    let fd = Darwin.open(record.fileURL.path, O_RDONLY | O_NOFOLLOW)
    if fd >= 0 {
      if Darwin.fsync(fd) != 0 { success = false }
      _ = Darwin.close(fd)
    } else {
      success = false
    }
    if active === record {
      active = nil
    }
    restorePlaybackSession()
    return success
  }

  private func pauseActiveForInterruption() {
    queue.async { [weak self] in
      guard let self, let record = self.active else { return }
      if !record.paused || record.failed {
        if record.failed {
          self.allocations[record.ownerId]?.state = "cancelled"
          _ = self.release(record)
          return
        }
        record.elapsedMillis = self.currentDurationMillis(record)
        record.recorder.pause()
        record.paused = true
      }
    }
  }

  public func definition() -> ModuleDefinition {
    Name("VeroryVault")

    OnCreate {
      self.interruptionObserver = NotificationCenter.default.addObserver(
        forName: AVAudioSession.interruptionNotification,
        object: AVAudioSession.sharedInstance(),
        queue: nil
      ) { [weak self] notification in
        guard let rawType = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
              let type = AVAudioSession.InterruptionType(rawValue: rawType),
              type == .began else {
          return
        }
        self?.pauseActiveForInterruption()
      }
    }

    OnAppEntersBackground {
      self.queue.async {
        self.foreground = false
      }
      self.pauseActiveForInterruption()
    }

    OnAppEntersForeground {
      self.queue.async {
        self.foreground = true
        // Never auto-resume recording on foreground transition.
      }
    }

    OnDestroy {
      if let observer = self.interruptionObserver {
        NotificationCenter.default.removeObserver(observer)
        self.interruptionObserver = nil
      }
      self.queue.async {
        self.foreground = false
        if let record = self.active {
          self.allocations[record.ownerId]?.state = "cancelled"
          _ = self.release(record)
        }
        self.allocations.removeAll()
      }
    }

    AsyncFunction("hasOwnershipMetadata") { (promise: Promise) in
      self.run(promise) {
        guard let library = FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask).first else {
          return false
        }
        guard let root = try self.existingDirectory(parent: library, name: "verory_local_vaults") else {
          return false
        }
        var present = false
        for name in ["", "-wal", "-shm", "-journal"].map({ self.registryName + $0 }) + [self.markerName] {
          let file = root.appendingPathComponent(name)
          try self.safeStoreFile(file)
          if FileManager.default.fileExists(atPath: file.path) {
            present = true
          }
        }
        return present
      }
    }

    AsyncFunction("storagePaths") { (promise: Promise) in
      self.run(promise) {
        let root = try self.registryRoot()
        try self.validateStore(root)
        return [
          "directory": root.path,
          "registryPath": root.appendingPathComponent(self.registryName).path,
          "databaseName": self.registryName,
        ]
      }
    }

    AsyncFunction("validateStorage") { (promise: Promise) in
      self.run(promise) {
        try self.validateStore(self.registryRoot())
        return nil
      }
    }

    AsyncFunction("readMarker") { (promise: Promise) in
      self.run(promise) {
        return try self.readMarkerInternal(self.registryRoot())
      }
    }

    AsyncFunction("writeMarkerOnce") { (installationId: String, promise: Promise) in
      self.run(promise) {
        guard Self.matchesRegex(installationId, pattern: "^[a-zA-Z0-9_-]{1,128}$") else {
          throw VaultError(code: "VAULT_MARKER_INVALID")
        }
        let root = try self.registryRoot()
        let file = root.appendingPathComponent(self.markerName)
        let data = try JSONSerialization.data(withJSONObject: ["installationId": installationId])
        let fd = Darwin.open(file.path, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, 0o600)
        guard fd >= 0 else { throw VaultError(code: "VAULT_MARKER_INVALID") }
        let written = data.withUnsafeBytes { ptr -> Int in
          guard let base = ptr.baseAddress else { return -1 }
          return Darwin.write(fd, base, data.count)
        }
        let synced = Darwin.fsync(fd)
        _ = Darwin.close(fd)
        guard written == data.count, synced == 0 else {
          throw VaultError(code: "VAULT_MARKER_INVALID")
        }
        try self.syncDirectory(root)
        return nil
      }
    }

    AsyncFunction("audioIdentity") { (uri: String, promise: Promise) in
      self.run(promise) {
        let inspected = try self.inspectAudio(uri)
        return [
          "identity": inspected.identity,
          "recorded": inspected.recorded,
        ]
      }
    }

    AsyncFunction("allocateRecordingUri") { (ownerId: String, promise: Promise) in
      self.run(promise) {
        try self.validateOwner(ownerId)
        if self.allocations[ownerId] != nil {
          throw VaultError(code: "VAULT_RECORDER_OWNER_USED")
        }
        let file = try self.audioRoot().appendingPathComponent("vault-recording-\(UUID().uuidString.lowercased()).m4a")
        if (try self.inspectAudio(file.absoluteString)).recorded {
          throw VaultError(code: "VAULT_RECORDER_PATH_NOT_FRESH")
        }
        self.allocations[ownerId] = Allocation(url: file, state: "allocated")
        return file.absoluteString
      }
    }

    AsyncFunction("startRecording") { (uri: String, ownerId: String, promise: Promise) in
      self.run(promise) {
        try self.validateOwner(ownerId)
        guard self.foreground else { throw VaultError(code: "VAULT_RECORDER_BACKGROUND") }
        guard var allocation = self.allocations[ownerId] else {
          throw VaultError(code: "VAULT_RECORDER_RESERVATION_REQUIRED")
        }
        guard allocation.state == "allocated" else {
          throw VaultError(code: "VAULT_RECORDER_OWNER_USED")
        }
        if let stale = self.active {
          self.allocations[stale.ownerId]?.state = "cancelled"
          _ = self.release(stale)
        }
        let inspected = try self.inspectAudio(uri)
        guard !inspected.recorded,
              allocation.url?.path == inspected.url.path,
              self.active == nil else {
          throw VaultError(code: "VAULT_RECORDER_PATH_NOT_FRESH")
        }
        guard self.hasMicPermission() else {
          throw VaultError(code: "VAULT_MIC_PERMISSION_REQUIRED")
        }
        // Claim file atomically to prohibit overwriting legacy or raced files.
        let fd = Darwin.open(inspected.url.path, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, 0o600)
        guard fd >= 0 else { throw VaultError(code: "VAULT_RECORDER_PATH_NOT_FRESH") }
        var physical = stat()
        let fstatOk = Darwin.fstat(fd, &physical) == 0
        _ = Darwin.close(fd)
        guard fstatOk else { throw VaultError(code: "VAULT_RECORDER_PATH_NOT_FRESH") }
        let identity = "inode:\(physical.st_dev):\(physical.st_ino)"

        allocation.state = "starting"
        self.allocations[ownerId] = allocation
        do {
          try self.configureRecordingSession()
          let settings: [String: Any] = [
            AVFormatIDKey: Int(kAudioFormatMPEG4AAC),
            AVSampleRateKey: 44100.0,
            AVNumberOfChannelsKey: 1,
            AVEncoderBitRateKey: 128000,
            AVEncoderAudioQualityKey: AVAudioQuality.high.rawValue,
          ]
          let recorder = try AVAudioRecorder(url: inspected.url, settings: settings)
          recorder.isMeteringEnabled = true
          guard recorder.prepareToRecord(), recorder.record() else {
            throw VaultError(code: "VAULT_NATIVE_OPERATION_FAILED")
          }
          let ownedRecord = ActiveRecording(
            ownerId: ownerId,
            fileURL: inspected.url,
            identity: identity,
            recorder: recorder,
            startedAt: ProcessInfo.processInfo.systemUptime
          )
          self.active = ownedRecord
          allocation.state = "recording"
          self.allocations[ownerId] = allocation
          return nil
        } catch {
          allocation.state = "failed"
          self.allocations[ownerId] = allocation
          if let activeRecord = self.active, activeRecord.ownerId == ownerId {
            _ = self.release(activeRecord)
          } else {
            self.restorePlaybackSession()
          }
          try? FileManager.default.removeItem(at: inspected.url)
          throw error
        }
      }
    }

    AsyncFunction("recordingStatus") { (ownerId: String, promise: Promise) in
      self.run(promise) {
        return self.statusPayload(try self.owned(ownerId))
      }
    }

    AsyncFunction("pauseRecording") { (ownerId: String, promise: Promise) in
      self.run(promise) {
        let record = try self.owned(ownerId)
        if !record.paused && !record.failed {
          record.elapsedMillis = self.currentDurationMillis(record)
          record.recorder.pause()
          record.paused = true
        }
        return self.statusPayload(record)
      }
    }

    AsyncFunction("resumeRecording") { (ownerId: String, promise: Promise) in
      self.run(promise) {
        let record = try self.owned(ownerId)
        guard self.foreground else { throw VaultError(code: "VAULT_RECORDER_BACKGROUND") }
        guard !record.failed, self.hasMicPermission() else {
          throw VaultError(code: "VAULT_MIC_PERMISSION_REQUIRED")
        }
        if record.paused {
          try self.configureRecordingSession()
          guard record.recorder.record() else {
            record.failed = true
            throw VaultError(code: "VAULT_NATIVE_OPERATION_FAILED")
          }
          record.startedAt = ProcessInfo.processInfo.systemUptime
          record.paused = false
        }
        return self.statusPayload(record)
      }
    }

    AsyncFunction("stopRecording") { (ownerId: String, promise: Promise) in
      self.run(promise) {
        let record = try self.owned(ownerId)
        let elapsed = self.currentDurationMillis(record)
        let success = self.release(record)
        self.allocations[ownerId]?.state = "stopped"
        let inspected = try self.inspectAudio(record.fileURL.absoluteString)
        let info = try self.statPath(inspected.url.path)
        guard success, elapsed > 0, inspected.recorded, inspected.identity == record.identity, info.st_size > 0 else {
          throw VaultError(code: "VAULT_RECORDING_INVALID")
        }
        return [
          "fileUri": record.fileURL.absoluteString,
          "durationMillis": elapsed,
          "sizeBytes": Double(info.st_size),
        ]
      }
    }

    AsyncFunction("cancelRecording") { (ownerId: String, promise: Promise) in
      self.run(promise) {
        try self.validateOwner(ownerId)
        if let existing = self.allocations[ownerId] {
          self.allocations[ownerId] = Allocation(url: existing.url, state: "cancelled")
        } else {
          self.allocations[ownerId] = Allocation(url: nil, state: "cancelled")
        }
        if let record = self.active, record.ownerId == ownerId {
          _ = self.release(record)
        }
        return nil
      }
    }
  }
}
