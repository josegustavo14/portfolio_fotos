export const CAMERA_SYNC_LAUNCH_AGENT_LABEL = "com.josealencar.camera-sync";

export interface InstallScriptOptions {
  apiUrl: string;
  token: string;
  cameraFilter: string;
  deleteAfterSync: boolean;
  fixInvalidDates: boolean;
}

/**
 * Native macOS ImageCaptureCore daemon + CLI (Swift).
 * Watches for USB PTP cameras (e.g., Fujifilm FinePix S2980), downloads images to a
 * temporary directory, hands off deduplication + variant generation + R2 upload to
 * sync-processor.mjs, and deletes ONLY files confirmed READY / exact_duplicate.
 */
export const CAMERA_WATCHER_SWIFT = String.raw`import Foundation
import ImageCaptureCore

struct SyncConfig: Codable {
    let apiUrl: String
    let token: String
    let cameraFilter: String
    let deleteAfterSync: Bool
    let fixInvalidDates: Bool
    let nodePath: String
}

struct ManifestItem: Codable {
    let id: String
    let filename: String
    let localPath: String
}

struct ProcessorResult: Codable {
    let uploaded: Int
    let duplicates: Int
    let failed: Int
    let wouldUpload: Int?
    let safeToDeleteIds: [String]
    let errors: [String]
}

let imageExtensions: Set<String> = ["jpg", "jpeg", "png", "webp", "heic", "tif", "tiff"]

func log(_ message: String) {
    let formatter = ISO8601DateFormatter()
    let line = "[\(formatter.string(from: Date()))] [camera-sync] \(message)\n"
    if let data = line.data(using: .utf8) {
        FileHandle.standardOutput.write(data)
    }
}

func notify(title: String, message: String) {
    let safeTitle = title.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "\"", with: "\\\"")
    let safeMessage = message.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "\"", with: "\\\"")
    let proc = Process()
    proc.executableURL = URL(fileURLWithPath: "/usr/bin/osascript")
    proc.arguments = ["-e", "display notification \"\(safeMessage)\" with title \"\(safeTitle)\""]
    try? proc.run()
}

func loadConfig(at path: String) throws -> SyncConfig {
    let data = try Data(contentsOf: URL(fileURLWithPath: path))
    return try JSONDecoder().decode(SyncConfig.self, from: data)
}

class CameraSyncAgent: NSObject, ICDeviceBrowserDelegate, ICCameraDeviceDelegate, ICCameraDeviceDownloadDelegate {
    let config: SyncConfig
    let processorPath: String
    let onceMode: Bool
    let dryRun: Bool
    let noDelete: Bool

    let browser = ICDeviceBrowser()
    var activeCamera: ICCameraDevice?
    var activeDeviceKey: String?
    var syncedDeviceKeys: Set<String> = []

    var pendingFiles: [ICCameraFile] = []
    var fileById: [String: ICCameraFile] = [:]
    var manifestItems: [ManifestItem] = []
    var currentIndex: Int = 0
    var tempDir: URL?
    var isSyncing = false
    var finishedOnce = false

    init(config: SyncConfig, processorPath: String, onceMode: Bool, dryRun: Bool, noDelete: Bool) {
        self.config = config
        self.processorPath = processorPath
        self.onceMode = onceMode
        self.dryRun = dryRun
        self.noDelete = noDelete
    }

    func start() {
        browser.delegate = self
        browser.browsedDeviceTypeMask = ICDeviceTypeMask(
            rawValue: ICDeviceTypeMask.camera.rawValue | ICDeviceLocationTypeMask.local.rawValue
        )!
        log("Iniciado (filtro='\(config.cameraFilter)', deleteAfterSync=\(config.deleteAfterSync && !noDelete && !dryRun), once=\(onceMode), dryRun=\(dryRun))")
        browser.start()
    }

    private func matchesFilter(_ name: String) -> Bool {
        let filter = config.cameraFilter.trimmingCharacters(in: .whitespacesAndNewlines)
        if filter.isEmpty || filter == "*" {
            return true
        }
        return name.localizedCaseInsensitiveContains(filter)
    }

    private func deviceKey(for device: ICDevice) -> String {
        return device.uuidString ?? device.name ?? "unknown-camera"
    }

    private func reportStatus(
        state: String,
        cameraName: String,
        totalFiles: Int = 0,
        completedFiles: Int = 0,
        uploaded: Int = 0,
        duplicates: Int = 0,
        failed: Int = 0,
        deleted: Int = 0,
        currentFile: String? = nil,
        message: String
    ) {
        if dryRun { return }
        let base = config.apiUrl.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        guard let url = URL(string: "\(base)/api/admin/camera-sync/status") else { return }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 5
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("Bearer \(config.token)", forHTTPHeaderField: "Authorization")

        var payload: [String: Any] = [
            "state": state,
            "cameraName": cameraName,
            "totalFiles": totalFiles,
            "completedFiles": completedFiles,
            "uploaded": uploaded,
            "duplicates": duplicates,
            "failed": failed,
            "deleted": deleted,
            "message": message
        ]
        if let currentFile = currentFile {
            payload["currentFile"] = currentFile
        }
        req.httpBody = try? JSONSerialization.data(withJSONObject: payload)
        URLSession.shared.dataTask(with: req) { _, _, _ in }.resume()
    }

    // MARK: - ICDeviceBrowserDelegate

    func deviceBrowser(_ browser: ICDeviceBrowser, didAdd device: ICDevice, moreComing: Bool) {
        let name = device.name ?? "Câmera USB"
        guard let cam = device as? ICCameraDevice else { return }

        if !matchesFilter(name) {
            log("Ignorando câmera '\(name)' (não corresponde ao filtro '\(config.cameraFilter)')")
            return
        }

        let key = deviceKey(for: device)
        if isSyncing || syncedDeviceKeys.contains(key) {
            return
        }

        log("Câmera detectada: \(name) (\(key))")
        notify(title: "Portfólio Auto-Sync", message: "\(name) detectada. Lendo fotos...")
        reportStatus(state: "detecting", cameraName: name, message: "Câmera conectada. Lendo catálogo de fotos...")

        isSyncing = true
        activeCamera = cam
        activeDeviceKey = key
        cam.delegate = self
        cam.requestOpenSession()
    }

    func deviceBrowser(_ browser: ICDeviceBrowser, didRemove device: ICDevice, moreGoing: Bool) {
        let key = deviceKey(for: device)
        let name = device.name ?? "Câmera USB"
        if syncedDeviceKeys.remove(key) != nil {
            log("Câmera desconectada: \(name) (pronta para próximo sync ao reconectar)")
        }
        if activeDeviceKey == key && isSyncing {
            log("Câmera desconectada durante a operação: \(name)")
            cleanupCurrentSync(markSynced: false)
        }
    }

    // MARK: - ICCameraDeviceDelegate

    func device(_ device: ICDevice, didOpenSessionWithError error: Error?) {
        if let error = error {
            let camName = device.name ?? "Câmera"
            log("Erro ao abrir sessão com \(camName): \(error.localizedDescription)")
            notify(title: "Portfólio Auto-Sync", message: "Falha ao abrir sessão com a câmera: \(error.localizedDescription)")
            reportStatus(state: "error", cameraName: camName, message: "Falha ao abrir sessão com a câmera: \(error.localizedDescription)")
            cleanupCurrentSync(markSynced: false)
            return
        }
        log("Sessão aberta com \(device.name ?? "câmera"). Aguardando catálogo completo...")
    }

    func deviceDidBecomeReady(withCompleteContentCatalog device: ICCameraDevice) {
        let camName = device.name ?? "Câmera"
        let allItems = (device.mediaFiles ?? []).compactMap { $0 as? ICCameraFile }
        let images = allItems.filter { file in
            let ext = URL(fileURLWithPath: file.name ?? "").pathExtension.lowercased()
            return imageExtensions.contains(ext)
        }

        log("Catálogo pronto em \(camName): \(images.count) imagem(ns) encontrada(s) de \(allItems.count) arquivo(s).")

        if images.isEmpty {
            notify(title: "Portfólio Auto-Sync", message: "\(camName): nenhuma foto nova para enviar.")
            reportStatus(state: "done", cameraName: camName, message: "Nenhuma foto encontrada na câmera.")
            device.requestCloseSession()
            cleanupCurrentSync(markSynced: true)
            return
        }

        reportStatus(
            state: "downloading",
            cameraName: camName,
            totalFiles: images.count,
            completedFiles: 0,
            message: "Baixando \(images.count) foto(s) da câmera..."
        )

        let sessionTmp = FileManager.default.temporaryDirectory
            .appendingPathComponent("portfolio-camera-sync-\(UUID().uuidString)", isDirectory: true)
        do {
            try FileManager.default.createDirectory(at: sessionTmp, withIntermediateDirectories: true)
        } catch {
            log("Erro ao criar pasta temporária: \(error)")
            device.requestCloseSession()
            cleanupCurrentSync(markSynced: false)
            return
        }

        self.tempDir = sessionTmp
        self.pendingFiles = images
        self.fileById = [:]
        self.manifestItems = []
        self.currentIndex = 0

        downloadNextFile()
    }

    private func downloadNextFile() {
        guard let cam = activeCamera, let tempDir = tempDir else {
            cleanupCurrentSync(markSynced: false)
            return
        }

        if currentIndex >= pendingFiles.count {
            runProcessorAndFinalize()
            return
        }

        let file = pendingFiles[currentIndex]
        let itemId = String(currentIndex)
        let originalName = file.name ?? "photo-\(itemId).jpg"
        let subDir = tempDir.appendingPathComponent(String(format: "%04d", currentIndex), isDirectory: true)

        do {
            try FileManager.default.createDirectory(at: subDir, withIntermediateDirectories: true)
        } catch {
            log("Erro criando subpasta para \(originalName): \(error)")
            currentIndex += 1
            downloadNextFile()
            return
        }

        fileById[itemId] = file
        log("Baixando (\(currentIndex + 1)/\(pendingFiles.count)): \(originalName)")
        reportStatus(
            state: "downloading",
            cameraName: cam.name ?? "Câmera",
            totalFiles: pendingFiles.count,
            completedFiles: currentIndex,
            currentFile: originalName,
            message: "Baixando da câmera (\(currentIndex + 1)/\(pendingFiles.count)): \(originalName)"
        )

        let options: [ICDownloadOption: Any] = [
            .downloadsDirectoryURL: subDir,
            .overwrite: true
        ]

        cam.requestDownloadFile(
            file,
            options: options,
            downloadDelegate: self,
            didDownloadSelector: #selector(didDownloadFile(_:error:options:contextInfo:)),
            contextInfo: nil
        )
    }

    @objc func didDownloadFile(
        _ file: ICCameraFile,
        error: Error?,
        options: [String: Any],
        contextInfo: UnsafeMutableRawPointer?
    ) {
        let itemId = String(currentIndex)
        let originalName = file.name ?? "photo-\(itemId).jpg"

        if let error = error {
            log("Erro ao baixar \(originalName): \(error.localizedDescription)")
        } else if let savedName = options[ICDownloadOption.savedFilename.rawValue] as? String,
                  let dirURL = options[ICDownloadOption.downloadsDirectoryURL.rawValue] as? URL {
            let localPath = dirURL.appendingPathComponent(savedName).path
            manifestItems.append(ManifestItem(id: itemId, filename: originalName, localPath: localPath))
        } else if let tempDir = tempDir {
            let fallbackPath = tempDir
                .appendingPathComponent(String(format: "%04d", currentIndex), isDirectory: true)
                .appendingPathComponent(originalName).path
            if FileManager.default.fileExists(atPath: fallbackPath) {
                manifestItems.append(ManifestItem(id: itemId, filename: originalName, localPath: fallbackPath))
            } else {
                log("Arquivo baixado não localizado para \(originalName)")
            }
        }

        currentIndex += 1
        downloadNextFile()
    }

    private func runProcessorAndFinalize() {
        guard let cam = activeCamera, let tempDir = tempDir else {
            cleanupCurrentSync(markSynced: false)
            return
        }

        let camName = cam.name ?? "Câmera"

        if manifestItems.isEmpty {
            log("Nenhum arquivo baixado com sucesso.")
            cam.requestCloseSession()
            cleanupCurrentSync(markSynced: false)
            return
        }

        let manifestURL = tempDir.appendingPathComponent("manifest.json")
        let resultURL = tempDir.appendingPathComponent("result.json")
        let configPath = NSHomeDirectory() + "/.portfolio-camera-sync/config.json"

        do {
            let manifestData = try JSONEncoder().encode(manifestItems)
            try manifestData.write(to: manifestURL)
        } catch {
            log("Erro gravando manifest.json: \(error)")
            cam.requestCloseSession()
            cleanupCurrentSync(markSynced: false)
            return
        }

        log("Processando \(manifestItems.count) foto(s) (SHA-256, EXIF, WebP, R2)...")

        DispatchQueue.global(qos: .userInitiated).async {
            let proc = Process()
            proc.executableURL = URL(fileURLWithPath: self.config.nodePath)
            var args = [self.processorPath, manifestURL.path, configPath, resultURL.path, "--camera", camName]
            if self.dryRun {
                args.append("--dry-run")
            }
            proc.arguments = args

            do {
                try proc.run()
                proc.waitUntilExit()
            } catch {
                DispatchQueue.main.async {
                    log("Erro ao executar processador Node (\(self.config.nodePath)): \(error)")
                    notify(title: "Portfólio Auto-Sync", message: "Erro ao executar Node: \(error.localizedDescription)")
                    self.reportStatus(state: "error", cameraName: camName, message: "Erro ao executar Node: \(error.localizedDescription)")
                    cam.requestCloseSession()
                    self.cleanupCurrentSync(markSynced: false)
                }
                return
            }

            let resultData = try? Data(contentsOf: resultURL)
            let result = resultData.flatMap { try? JSONDecoder().decode(ProcessorResult.self, from: $0) }

            DispatchQueue.main.async {
                guard let res = result else {
                    log("Processador encerrou (status \(proc.terminationStatus)) sem result.json válido.")
                    notify(title: "Portfólio Auto-Sync", message: "Falha no processamento das fotos. Nenhuma foto foi apagada.")
                    self.reportStatus(state: "error", cameraName: camName, message: "Falha no processamento das fotos. Nenhuma foto foi apagada.")
                    cam.requestCloseSession()
                    self.cleanupCurrentSync(markSynced: false)
                    return
                }

                let shouldDelete = self.config.deleteAfterSync && !self.noDelete && !self.dryRun
                let filesToDelete = shouldDelete ? res.safeToDeleteIds.compactMap { self.fileById[$0] } : []

                if !filesToDelete.isEmpty {
                    log("Apagando \(filesToDelete.count) foto(s) confirmada(s) da câmera...")
                    self.reportStatus(
                        state: "deleting",
                        cameraName: camName,
                        totalFiles: self.manifestItems.count,
                        completedFiles: self.manifestItems.count,
                        uploaded: res.uploaded,
                        duplicates: res.duplicates,
                        failed: res.failed,
                        message: "Removendo \(filesToDelete.count) foto(s) confirmada(s) da câmera..."
                    )
                    _ = cam.requestDeleteFiles(
                        filesToDelete,
                        deleteFailed: { failedMap in
                            for (_, item) in failedMap {
                                log("Falha ao remover da câmera: \(item.name ?? "arquivo")")
                            }
                        },
                        completion: { deleteResult, deleteError in
                            let deletedCount = deleteResult[.successful]?.count ?? 0
                            if let deleteError = deleteError {
                                log("Aviso ao apagar da câmera: \(deleteError.localizedDescription)")
                            } else {
                                log("Removida(s) da câmera: \(deletedCount) foto(s).")
                            }
                            self.finishNotification(camName: camName, result: res, deletedCount: deletedCount)
                            cam.requestCloseSession()
                            self.cleanupCurrentSync(markSynced: true)
                        }
                    )
                } else {
                    self.finishNotification(camName: camName, result: res, deletedCount: 0)
                    cam.requestCloseSession()
                    self.cleanupCurrentSync(markSynced: true)
                }
            }
        }
    }

    private func finishNotification(camName: String, result: ProcessorResult, deletedCount: Int) {
        if dryRun {
            let msg = "\(camName) [simulação]: \(result.wouldUpload ?? 0) nova(s), \(result.duplicates) duplicada(s). Nada enviado ou apagado."
            log(msg)
            notify(title: "Portfólio Auto-Sync", message: msg)
            return
        }

        var parts: [String] = []
        if result.uploaded > 0 { parts.append("\(result.uploaded) publicada(s)") }
        if result.duplicates > 0 { parts.append("\(result.duplicates) duplicada(s)") }
        if deletedCount > 0 { parts.append("\(deletedCount) removida(s) da câmera") }
        if result.failed > 0 { parts.append("\(result.failed) falha(s) mantida(s) na câmera") }

        let summary = parts.isEmpty ? "Nenhuma alteração." : parts.joined(separator: " · ")
        log("Concluído (\(camName)): \(summary)")
        notify(title: "Portfólio Auto-Sync", message: "\(camName): \(summary)")
        reportStatus(
            state: result.failed > 0 && result.uploaded == 0 && result.duplicates == 0 ? "error" : "done",
            cameraName: camName,
            totalFiles: manifestItems.count,
            completedFiles: manifestItems.count,
            uploaded: result.uploaded,
            duplicates: result.duplicates,
            failed: result.failed,
            deleted: deletedCount,
            message: summary
        )
    }

    private func cleanupCurrentSync(markSynced: Bool) {
        if let tempDir = tempDir {
            try? FileManager.default.removeItem(at: tempDir)
            self.tempDir = nil
        }
        if markSynced, let key = activeDeviceKey {
            syncedDeviceKeys.insert(key)
        }
        pendingFiles = []
        fileById = [:]
        manifestItems = []
        currentIndex = 0
        activeCamera = nil
        activeDeviceKey = nil
        isSyncing = false

        if onceMode {
            finishedOnce = true
        }
    }

    func device(_ device: ICDevice, didCloseSessionWithError error: Error?) {}
    func didRemove(_ device: ICDevice) {}
    func deviceDidBecomeReady(_ device: ICDevice) {}
    func cameraDevice(_ camera: ICCameraDevice, didAdd items: [ICCameraItem]) {}
    func cameraDevice(_ camera: ICCameraDevice, didRemove items: [ICCameraItem]) {}
    func cameraDevice(_ camera: ICCameraDevice, didRenameItems items: [ICCameraItem]) {}
    func cameraDevice(_ camera: ICCameraDevice, didReceiveThumbnail thumbnail: CGImage?, for item: ICCameraItem, error: Error?) {}
    func cameraDevice(_ camera: ICCameraDevice, didReceiveMetadata metadata: [AnyHashable: Any]?, for item: ICCameraItem, error: Error?) {}
    func cameraDeviceDidChangeCapability(_ camera: ICCameraDevice) {}
    func cameraDevice(_ camera: ICCameraDevice, didReceivePTPEvent eventData: Data) {}
    func cameraDeviceDidRemoveAccessRestriction(_ device: ICDevice) {}
    func cameraDeviceDidEnableAccessRestriction(_ device: ICDevice) {}
}

// MARK: - Main Entrypoint

let args = CommandLine.arguments
let onceMode = args.contains("--once")
let dryRun = args.contains("--dry-run")
let noDelete = args.contains("--no-delete")

let homeDir = NSHomeDirectory()
let defaultConfigPath = homeDir + "/.portfolio-camera-sync/config.json"
let processorPath = homeDir + "/.portfolio-camera-sync/processor/sync-processor.mjs"

var configPath = defaultConfigPath
if let idx = args.firstIndex(of: "--config"), idx + 1 < args.count {
    configPath = args[idx + 1]
}

do {
    let config = try loadConfig(at: configPath)
    let agent = CameraSyncAgent(
        config: config,
        processorPath: processorPath,
        onceMode: onceMode,
        dryRun: dryRun,
        noDelete: noDelete
    )
    agent.start()

    if onceMode {
        let deadline = Date().addingTimeInterval(300)
        let detectDeadline = Date().addingTimeInterval(12)
        while !agent.finishedOnce && Date() < deadline {
            if !agent.isSyncing && Date() > detectDeadline {
                log("Nenhuma câmera compatível encontrada em 12s (verifique se a câmera está ligada no cabo).")
                break
            }
            RunLoop.main.run(until: Date().addingTimeInterval(0.15))
        }
    } else {
        RunLoop.main.run()
    }
} catch {
    fputs("[camera-sync] Erro fatal ao carregar configuração (\(configPath)): \(error)\n", stderr)
    exit(1)
}
`;

/**
 * Standalone Node.js image pipeline matching browser-image-pipeline.ts 1:1.
 * Computes SHA-256 + dHash, deduplicates via /api/admin/uploads/check,
 * generates GPS-stripped JPEG (Full/4K/Web) + WebP (2400/1280/960/640) +
 * OKLCH palette + 64-bin RGB histogram + ThumbHash + EXIF, uploads to R2,
 * and publishes immediately as READY via /api/admin/uploads.
 */
export const SYNC_PROCESSOR_MJS = String.raw`import crypto from "node:crypto";
import fs from "node:fs/promises";
import exifr from "exifr";
import sharp from "sharp";
import { rgbaToThumbHash } from "thumbhash";

const [, , manifestPath, configPath, resultPath, ...extraArgs] = process.argv;
const DRY_RUN = extraArgs.includes("--dry-run");
const camFlagIdx = extraArgs.indexOf("--camera");
const CAMERA_NAME = camFlagIdx >= 0 && extraArgs[camFlagIdx + 1] ? extraArgs[camFlagIdx + 1] : "Câmera USB";

if (!manifestPath || !configPath || !resultPath) {
  console.error("Usage: node sync-processor.mjs <manifest.json> <config.json> <result.json> [--dry-run]");
  process.exit(1);
}

function log(msg) {
  console.log("[" + new Date().toISOString() + "] [processor] " + msg);
}

function srgbChannelToLinear(c) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function rgbToOklch(r, g, b) {
  const lr = srgbChannelToLinear(r);
  const lg = srgbChannelToLinear(g);
  const lb = srgbChannelToLinear(b);

  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const b_ = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;

  const C = Math.sqrt(a * a + b_ * b_);
  let H = (Math.atan2(b_, a) * 180) / Math.PI;
  if (H < 0) H += 360;

  return {
    l: Math.max(0, Math.min(1, Number(L.toFixed(4)))),
    c: Number(C.toFixed(4)),
    h: Number((C < 0.005 ? 0 : H).toFixed(2)),
  };
}

function rgbToHex(r, g, b) {
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

function computeDHashFromGray9x8(gray72) {
  let hi = 0;
  let lo = 0;
  let bitIdx = 0;
  for (let row = 0; row < 8; row++) {
    const rowOffset = row * 9;
    for (let col = 0; col < 8; col++) {
      const left = gray72[rowOffset + col] ?? 0;
      const right = gray72[rowOffset + col + 1] ?? 0;
      const bit = left > right ? 1 : 0;
      if (bitIdx < 32) hi = (hi << 1) | bit;
      else lo = (lo << 1) | bit;
      bitIdx++;
    }
  }
  return (
    (hi >>> 0).toString(16).padStart(8, "0") +
    (lo >>> 0).toString(16).padStart(8, "0")
  );
}

function formatShutter(exposureTime) {
  if (!exposureTime || exposureTime <= 0) return null;
  if (exposureTime >= 1) return exposureTime.toFixed(1).replace(/\.0$/, "") + "s";
  return "1/" + Math.round(1 / exposureTime) + "s";
}

async function extractExif(buffer, fixInvalidDates) {
  const empty = {
    camera: null,
    lens: null,
    focalLengthMm: null,
    aperture: null,
    shutterSpeed: null,
    iso: null,
    takenAt: null,
    colorSpace: null,
  };
  try {
    const raw = await exifr.parse(buffer, {
      gps: false,
      tiff: true,
      exif: true,
      xmp: true,
      icc: false,
    });
    if (!raw) return empty;

    const make = typeof raw.Make === "string" ? raw.Make.trim() : "";
    const model = typeof raw.Model === "string" ? raw.Model.trim() : "";
    const camera =
      model && make && !model.toLowerCase().startsWith(make.toLowerCase())
        ? make + " " + model
        : model || make || null;

    const aperture =
      typeof raw.FNumber === "number" ? "f/" + Number(raw.FNumber.toFixed(1)) : null;

    let takenAt =
      raw.DateTimeOriginal instanceof Date
        ? raw.DateTimeOriginal.toISOString()
        : typeof raw.DateTimeOriginal === "string"
          ? raw.DateTimeOriginal
          : null;

    if (takenAt && fixInvalidDates) {
      const parsed = new Date(takenAt);
      if (!Number.isNaN(parsed.getTime()) && parsed.getUTCFullYear() < 2005) {
        takenAt = null;
      }
    }

    return {
      camera,
      lens: typeof raw.LensModel === "string" ? raw.LensModel.trim() : null,
      focalLengthMm:
        typeof raw.FocalLength === "number" ? Math.round(raw.FocalLength) : null,
      aperture,
      shutterSpeed: formatShutter(raw.ExposureTime),
      iso: typeof raw.ISO === "number" ? raw.ISO : null,
      takenAt,
      colorSpace:
        typeof raw.ColorSpace === "string"
          ? raw.ColorSpace
          : raw.ColorSpace === 1
            ? "sRGB"
            : null,
    };
  } catch {
    return empty;
  }
}

async function computeBufferDHash(rawBuffer) {
  const dHashRaw = await sharp(rawBuffer, { failOn: "none" })
    .rotate()
    .greyscale()
    .resize(9, 8, { fit: "fill" })
    .raw()
    .toBuffer();
  return computeDHashFromGray9x8(dHashRaw);
}

async function processPhotoBuffer(rawBuffer, contentHash, precomputedDHash, fixInvalidDates) {
  const base = sharp(rawBuffer, { failOn: "none" }).rotate();
  const meta = await base.metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  const isRawJpeg =
    rawBuffer.length >= 2 && rawBuffer[0] === 0xff && rawBuffer[1] === 0xd8;

  const [
    exif,
    thumbRaw,
    analysisRaw,
    perceptualHash,
    original,
    download4k,
    downloadWeb,
    webp2400,
    webp1280,
    webp960,
    webp640,
  ] = await Promise.all([
    extractExif(rawBuffer, fixInvalidDates),
    base.clone().resize(100, 100, { fit: "inside" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
    base.clone().resize(256, 256, { fit: "inside" }).removeAlpha().raw().toBuffer({ resolveWithObject: true }),
    precomputedDHash ? Promise.resolve(precomputedDHash) : computeBufferDHash(rawBuffer),
    isRawJpeg
      ? Promise.resolve(rawBuffer)
      : base.clone().keepIccProfile().jpeg({ quality: 98, chromaSubsampling: "4:4:4", mozjpeg: true }).toBuffer(),
    base.clone().keepIccProfile().resize(3840, 3840, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 94, mozjpeg: true }).toBuffer(),
    base.clone().keepIccProfile().resize(1920, 1920, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 90, mozjpeg: true }).toBuffer(),
    base.clone().resize(2400, 2400, { fit: "inside", withoutEnlargement: true }).webp({ quality: 86 }).toBuffer(),
    base.clone().resize(1280, 1280, { fit: "inside", withoutEnlargement: true }).webp({ quality: 83 }).toBuffer(),
    base.clone().resize(960, 960, { fit: "inside", withoutEnlargement: true }).webp({ quality: 81 }).toBuffer(),
    base.clone().resize(640, 640, { fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer(),
  ]);

  const hashBytes = rgbaToThumbHash(thumbRaw.info.width, thumbRaw.info.height, thumbRaw.data);
  const thumbhash = Buffer.from(hashBytes).toString("base64");

  const { data, info } = analysisRaw;
  const pixelCount = info.width * info.height;
  const bins = 64;
  const rHist = new Array(bins).fill(0);
  const gHist = new Array(bins).fill(0);
  const bHist = new Array(bins).fill(0);
  const lHist = new Array(bins).fill(0);

  let totalL = 0;
  const buckets = new Map();

  for (let i = 0; i < data.length; i += 3) {
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;

    const rBin = Math.min(bins - 1, r >> 2);
    const gBin = Math.min(bins - 1, g >> 2);
    const bBin = Math.min(bins - 1, b >> 2);
    const luma8 = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
    const lBin = Math.min(bins - 1, luma8 >> 2);

    rHist[rBin]++;
    gHist[gBin]++;
    bHist[bBin]++;
    lHist[lBin]++;

    totalL += rgbToOklch(r, g, b).l;

    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const existing = buckets.get(key);
    if (existing) {
      existing.count++;
      existing.r += r;
      existing.g += g;
      existing.b += b;
    } else {
      buckets.set(key, { count: 1, r, g, b });
    }
  }

  const maxBin = Math.max(1, ...rHist, ...gHist, ...bHist, ...lHist);
  const normalize = (arr) => arr.map((v) => Number((v / maxBin).toFixed(4)));

  const sortedBuckets = [...buckets.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const palette = sortedBuckets.map((bk) => {
    const avgR = bk.r / bk.count;
    const avgG = bk.g / bk.count;
    const avgB = bk.b / bk.count;
    const oklch = rgbToOklch(avgR, avgG, avgB);
    return {
      hex: rgbToHex(avgR, avgG, avgB),
      ratio: Number((bk.count / pixelCount).toFixed(4)),
      l: oklch.l,
      c: oklch.c,
      h: oklch.h,
    };
  });

  const primary = palette[0] ?? {
    hex: "#121214",
    ratio: 1,
    l: 0.2,
    c: 0,
    h: 0,
  };

  return {
    width,
    height,
    fileSizeBytes: original.byteLength,
    contentHash,
    perceptualHash,
    thumbhash,
    exif,
    luminance: Number((totalL / Math.max(1, pixelCount)).toFixed(4)),
    dominantHue: primary.h,
    dominantHex: primary.hex,
    palette,
    histogram: {
      bins,
      r: normalize(rHist),
      g: normalize(gHist),
      b: normalize(bHist),
      luma: normalize(lHist),
    },
    buffers: {
      original,
      download4k,
      downloadWeb,
      webp2400,
      webp1280,
      webp960,
      webp640,
    },
  };
}

async function putWithRetry(url, body, contentType, retries = 2) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": contentType },
        body,
      });
      if (res.ok) return;
      lastErr = new Error("HTTP " + res.status + " uploading to R2");
    } catch (err) {
      lastErr = err;
    }
    if (attempt < retries) {
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }
  }
  throw lastErr;
}

async function main() {
  const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
  const config = JSON.parse(await fs.readFile(configPath, "utf8"));
  const apiUrl = config.apiUrl.replace(/\/+$/, "");
  const authHeaders = {
    "Content-Type": "application/json",
    Authorization: "Bearer " + config.token,
  };

  const result = {
    uploaded: 0,
    duplicates: 0,
    failed: 0,
    wouldUpload: 0,
    safeToDeleteIds: [],
    errors: [],
  };

  async function reportStatus(patch) {
    if (DRY_RUN) return;
    try {
      await fetch(apiUrl + "/api/admin/camera-sync/status", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          state: "processing",
          cameraName: CAMERA_NAME,
          totalFiles: manifest.length,
          completedFiles: result.uploaded + result.duplicates + result.failed,
          uploaded: result.uploaded,
          duplicates: result.duplicates,
          failed: result.failed,
          deleted: 0,
          currentFile: null,
          ...patch,
        }),
      });
    } catch {
      // Non-blocking status update
    }
  }

  await reportStatus({
    message: "Calculando SHA-256 + dHash e verificando duplicatas no acervo...",
  });

  // 1. Compute SHA-256 + perceptual dHash of raw camera files
  const entries = [];
  for (const item of manifest) {
    try {
      const buf = await fs.readFile(item.localPath);
      const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
      const dhash = await computeBufferDHash(buf);
      entries.push({ ...item, buf, sha256, dhash });
    } catch (err) {
      result.failed++;
      result.errors.push(item.filename + ": " + (err instanceof Error ? err.message : String(err)));
    }
  }

  if (entries.length === 0) {
    await fs.writeFile(resultPath, JSON.stringify(result, null, 2));
    return;
  }

  // 2. Batch check exact SHA-256 AND perceptual dHash duplicates against portfolio API (chunks of 100)
  const confirmedDuplicates = new Map();
  for (let i = 0; i < entries.length; i += 100) {
    const chunk = entries.slice(i, i + 100);
    const checkRes = await fetch(apiUrl + "/api/admin/uploads/check", {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        items: chunk.map((e) => ({
          localId: e.id,
          filename: e.filename,
          contentHash: e.sha256,
          perceptualHash: e.dhash,
        })),
      }),
    });

    if (!checkRes.ok) {
      const text = await checkRes.text().catch(() => "");
      throw new Error("Falha ao checar duplicatas (HTTP " + checkRes.status + "): " + text);
    }

    const checkData = await checkRes.json();
    for (const r of checkData.results ?? []) {
      const st = r.match?.status;
      const isPersisted = st === "READY" || st === "ARCHIVED";
      if (r.status === "exact_duplicate" && isPersisted) {
        confirmedDuplicates.set(r.localId, {
          kind: "exact",
          title: r.match.title,
          distance: 0,
        });
      } else if (
        r.status === "visual_duplicate" &&
        isPersisted &&
        typeof r.match?.distance === "number" &&
        r.match.distance <= 2
      ) {
        confirmedDuplicates.set(r.localId, {
          kind: "visual",
          title: r.match.title,
          distance: r.match.distance,
        });
      }
    }
  }

  const confirmedBatchHashes = new Set();
  const confirmedBatchDHashes = new Set();

  // 3. Process and upload each unique image
  for (let idx = 0; idx < entries.length; idx++) {
    const entry = entries[idx];
    const existing = confirmedDuplicates.get(entry.id);
    if (existing) {
      const reason =
        existing.kind === "exact"
          ? 'SHA-256 igual a "' + existing.title + '"'
          : 'imagem idêntica a "' + existing.title + '" (dHash dist=' + existing.distance + ")";
      log("[duplicata] " + entry.filename + " -> " + reason + " (segura para remover da câmera)");
      result.duplicates++;
      result.safeToDeleteIds.push(entry.id);
      confirmedBatchHashes.add(entry.sha256);
      confirmedBatchDHashes.add(entry.dhash);
      await reportStatus({
        currentFile: entry.filename,
        message: "Duplicata ignorada (" + (idx + 1) + "/" + entries.length + "): " + entry.filename,
      });
      continue;
    }

    if (confirmedBatchHashes.has(entry.sha256) || confirmedBatchDHashes.has(entry.dhash)) {
      log("[duplicata] " + entry.filename + " duplicada neste mesmo lote (segura para remover)");
      result.duplicates++;
      result.safeToDeleteIds.push(entry.id);
      continue;
    }

    if (DRY_RUN) {
      log("[simulação] " + entry.filename + " -> nova foto (SHA " + entry.sha256.slice(0, 12) + ", dHash " + entry.dhash + ")");
      result.wouldUpload++;
      continue;
    }

    try {
      log("[processando] " + entry.filename + "...");
      await reportStatus({
        currentFile: entry.filename,
        message: "Processando e enviando (" + (idx + 1) + "/" + entries.length + "): " + entry.filename,
      });
      const processed = await processPhotoBuffer(
        entry.buf,
        entry.sha256,
        entry.dhash,
        config.fixInvalidDates !== false
      );

      const prepRes = await fetch(apiUrl + "/api/admin/uploads", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          action: "prepare-browser",
          filename: entry.filename,
          fileSize: processed.fileSizeBytes,
          contentHash: processed.contentHash,
          perceptualHash: processed.perceptualHash,
        }),
      });

      if (prepRes.status === 409) {
        const dupBody = await prepRes.json().catch(() => ({}));
        const dupStatus = dupBody?.duplicate?.status;
        if (dupStatus === "READY" || dupStatus === "ARCHIVED") {
          log("[duplicata] " + entry.filename + " já confirmada no servidor.");
          result.duplicates++;
          result.safeToDeleteIds.push(entry.id);
          confirmedBatchHashes.add(entry.sha256);
          confirmedBatchDHashes.add(entry.dhash);
          continue;
        }
        throw new Error(dupBody?.error || "Conflito ao preparar upload");
      }

      if (!prepRes.ok) {
        const errBody = await prepRes.json().catch(() => ({}));
        throw new Error(errBody?.error || "HTTP " + prepRes.status + " em prepare-browser");
      }

      const { photoId, keys, uploadUrls } = await prepRes.json();

      await Promise.all([
        putWithRetry(uploadUrls.original, processed.buffers.original, "image/jpeg"),
        putWithRetry(uploadUrls.download4k, processed.buffers.download4k, "image/jpeg"),
        putWithRetry(uploadUrls.downloadWeb, processed.buffers.downloadWeb, "image/jpeg"),
        putWithRetry(uploadUrls.webp2400, processed.buffers.webp2400, "image/webp"),
        putWithRetry(uploadUrls.webp1280, processed.buffers.webp1280, "image/webp"),
        putWithRetry(uploadUrls.webp960, processed.buffers.webp960, "image/webp"),
        putWithRetry(uploadUrls.webp640, processed.buffers.webp640, "image/webp"),
      ]);

      const pubRes = await fetch(apiUrl + "/api/admin/uploads", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          action: "publish-browser",
          photoId,
          width: processed.width,
          height: processed.height,
          fileSizeBytes: processed.fileSizeBytes,
          contentHash: processed.contentHash,
          perceptualHash: processed.perceptualHash,
          thumbhash: processed.thumbhash,
          exif: processed.exif,
          luminance: processed.luminance,
          dominantHue: processed.dominantHue,
          dominantHex: processed.dominantHex,
          palette: processed.palette,
          histogram: processed.histogram,
          keys,
        }),
      });

      if (!pubRes.ok) {
        const errBody = await pubRes.json().catch(() => ({}));
        throw new Error(errBody?.error || "HTTP " + pubRes.status + " em publish-browser");
      }

      const pubData = await pubRes.json();
      if (!pubData.ok || (pubData.status !== "READY" && pubData.status !== "ARCHIVED")) {
        throw new Error("Resposta inesperada ao publicar foto");
      }

      log("[enviada] " + entry.filename + " -> " + pubData.status + " (" + processed.width + "x" + processed.height + ")");
      result.uploaded++;
      result.safeToDeleteIds.push(entry.id);
      confirmedBatchHashes.add(entry.sha256);
      confirmedBatchDHashes.add(entry.dhash);
      await reportStatus({
        currentFile: entry.filename,
        message: "Enviada p/ triagem (" + (idx + 1) + "/" + entries.length + "): " + entry.filename,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      log("[erro] " + entry.filename + ": " + msg + " (mantida na câmera por segurança)");
      result.failed++;
      result.errors.push(entry.filename + ": " + msg);
    }
  }

  await fs.writeFile(resultPath, JSON.stringify(result, null, 2));
}

main().catch(async (err) => {
  console.error("[processor] Erro fatal:", err);
  process.exit(1);
});
`;

function shellSingleQuote(value: string): string {
  return "'" + value.replace(/'/g, "'\\''") + "'";
}

/**
 * Generates the self-contained macOS bash installer script served from /api/admin/camera-sync/install.
 * Compiles the native Swift watcher locally (zero Gatekeeper prompts), installs sharp/exifr/thumbhash
 * in ~/.portfolio-camera-sync/processor, writes config.json, and registers the LaunchAgent.
 */
export function buildMacInstallScript(opts: InstallScriptOptions): string {
  const apiUrl = opts.apiUrl.replace(/\/+$/, "");
  const label = CAMERA_SYNC_LAUNCH_AGENT_LABEL;

  const configJson = JSON.stringify(
    {
      apiUrl,
      token: opts.token,
      cameraFilter: opts.cameraFilter,
      deleteAfterSync: opts.deleteAfterSync,
      fixInvalidDates: opts.fixInvalidDates,
      nodePath: "__NODE_PATH__",
    },
    null,
    2
  );

  return `#!/usr/bin/env bash
set -euo pipefail

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "Erro: este instalador é exclusivo para macOS." >&2
  exit 1
fi

API_URL=${shellSingleQuote(apiUrl)}
SYNC_TOKEN=${shellSingleQuote(opts.token)}
BASE_DIR="$HOME/.portfolio-camera-sync"
BIN_DIR="$BASE_DIR/bin"
PROC_DIR="$BASE_DIR/processor"
LOG_DIR="$BASE_DIR/logs"
PLIST_PATH="$HOME/Library/LaunchAgents/${label}.plist"

echo "==> Instalando Portfólio Auto-Sync para macOS..."
echo "    Servidor: $API_URL"

if ! command -v swiftc >/dev/null 2>&1; then
  echo "Erro: swiftc não encontrado. Instale o Xcode Command Line Tools com:" >&2
  echo "  xcode-select --install" >&2
  exit 1
fi

NODE_BIN="$(command -v node || true)"
if [[ -z "$NODE_BIN" ]]; then
  for candidate in /opt/homebrew/bin/node /usr/local/bin/node; do
    if [[ -x "$candidate" ]]; then
      NODE_BIN="$candidate"
      break
    fi
  done
fi

if [[ -z "$NODE_BIN" ]]; then
  echo "Erro: Node.js (>= 18) não encontrado. Instale via https://nodejs.org ou 'brew install node'." >&2
  exit 1
fi

NPM_BIN="$(dirname "$NODE_BIN")/npm"
if [[ ! -x "$NPM_BIN" ]]; then
  NPM_BIN="$(command -v npm)"
fi

mkdir -p "$BIN_DIR" "$PROC_DIR" "$LOG_DIR" "$HOME/Library/LaunchAgents"

echo "==> Baixando agente nativo (ImageCaptureCore) e processador..."
curl -fsSL -H "Authorization: Bearer $SYNC_TOKEN" "$API_URL/api/admin/camera-sync/install?file=swift" -o "$BASE_DIR/camera-watcher.swift"
curl -fsSL -H "Authorization: Bearer $SYNC_TOKEN" "$API_URL/api/admin/camera-sync/install?file=processor" -o "$PROC_DIR/sync-processor.mjs"

echo "==> Compilando binário nativo Swift (sem bloqueio do Gatekeeper)..."
swiftc -O -framework Foundation -framework ImageCaptureCore "$BASE_DIR/camera-watcher.swift" -o "$BIN_DIR/camera-watcher"
chmod +x "$BIN_DIR/camera-watcher"

echo "==> Instalando dependências de imagem (sharp, exifr, thumbhash)..."
cat > "$PROC_DIR/package.json" <<'PKG_EOF'
{
  "name": "portfolio-camera-sync-processor",
  "private": true,
  "type": "module",
  "dependencies": {
    "exifr": "^7.1.3",
    "sharp": "^0.33.5",
    "thumbhash": "^0.1.1"
  }
}
PKG_EOF
(cd "$PROC_DIR" && "$NPM_BIN" install --omit=dev --no-audit --no-fund >/dev/null)

echo "==> Salvando configuração segura (~/.portfolio-camera-sync/config.json)..."
cat > "$BASE_DIR/config.json" <<'CFG_EOF'
${configJson}
CFG_EOF
"$NODE_BIN" -e '
const fs = require("fs");
const p = process.argv[1];
const cfg = JSON.parse(fs.readFileSync(p, "utf8"));
cfg.nodePath = process.argv[2];
fs.writeFileSync(p, JSON.stringify(cfg, null, 2) + "\\n", { mode: 0o600 });
' "$BASE_DIR/config.json" "$NODE_BIN"
chmod 600 "$BASE_DIR/config.json"

echo "==> Criando comando utilitário ~/.portfolio-camera-sync/bin/portfolio-camera-sync..."
cat > "$BIN_DIR/portfolio-camera-sync" <<'CLI_EOF'
#!/usr/bin/env bash
set -euo pipefail
BASE_DIR="$HOME/.portfolio-camera-sync"
PLIST_PATH="$HOME/Library/LaunchAgents/${label}.plist"
CMD="\${1:-status}"

case "$CMD" in
  once)
    shift || true
    exec "$BASE_DIR/bin/camera-watcher" --once "$@"
    ;;
  dry-run)
    exec "$BASE_DIR/bin/camera-watcher" --once --dry-run
    ;;
  logs)
    tail -n 60 -f "$BASE_DIR/logs/sync.log"
    ;;
  status)
    launchctl print "gui/$(id -u)/${label}" 2>/dev/null | head -n 25 || echo "Serviço não está rodando."
    ;;
  restart)
    launchctl bootout "gui/$(id -u)" "$PLIST_PATH" 2>/dev/null || true
    launchctl bootstrap "gui/$(id -u)" "$PLIST_PATH"
    echo "Serviço reiniciado."
    ;;
  uninstall)
    launchctl bootout "gui/$(id -u)" "$PLIST_PATH" 2>/dev/null || true
    rm -f "$PLIST_PATH"
    rm -rf "$BASE_DIR"
    echo "Portfólio Auto-Sync removido com sucesso."
    ;;
  *)
    echo "Uso: portfolio-camera-sync {status|once|dry-run|logs|restart|uninstall}"
    exit 1
    ;;
esac
CLI_EOF
chmod +x "$BIN_DIR/portfolio-camera-sync"

echo "==> Registrando LaunchAgent (${label})..."
cat > "$PLIST_PATH" <<PLIST_EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${label}</string>
  <key>ProgramArguments</key>
  <array>
    <string>$BIN_DIR/camera-watcher</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>$LOG_DIR/sync.log</string>
  <key>StandardErrorPath</key>
  <string>$LOG_DIR/sync.log</string>
</dict>
</plist>
PLIST_EOF

launchctl bootout "gui/$(id -u)" "$PLIST_PATH" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST_PATH"

osascript -e 'display notification "Instalado! Conecte e ligue sua câmera USB para sincronizar automaticamente." with title "Portfólio Auto-Sync"' 2>/dev/null || true

echo ""
echo "✓ Portfólio Auto-Sync instalado e rodando em segundo plano!"
echo "  - Logs:      ~/.portfolio-camera-sync/bin/portfolio-camera-sync logs"
echo "  - Testar:    ~/.portfolio-camera-sync/bin/portfolio-camera-sync dry-run"
echo "  - Status:    ~/.portfolio-camera-sync/bin/portfolio-camera-sync status"
echo "  - Remover:   ~/.portfolio-camera-sync/bin/portfolio-camera-sync uninstall"
`;
}
