"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  Check,
  FolderPlus,
  Images,
  LogOut,
  Pencil,
  RefreshCw,
  RotateCcw,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import type { PhotoStatus } from "@portfolio/shared";
import {
  computeFileSha256,
  processPhotoInBrowser,
} from "@/lib/browser-image-pipeline";
import { CameraSyncPanel } from "@/components/CameraSyncPanel";
import { CameraSyncLiveBanner } from "@/components/CameraSyncLiveBanner";

interface AdminPhoto {
  id: string;
  slug: string;
  title: string;
  originalFilename: string | null;
  status: PhotoStatus;
  width: number | null;
  height: number | null;
  fileSizeBytes: number | null;
  luminance: number | null;
  dominantHex: string | null;
  aiCaption: string | null;
  aiTags: string[];
  downloadCount: number;
  previewUrl: string | null;
  albums: { id: string; title: string }[];
  createdAt: string;
  updatedAt: string;
}

interface AdminAlbum {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  coverPhotoId: string | null;
  slideshowIntervalSec: number;
  sortOrder: number;
  photoCount: number;
  photoIds: string[];
  createdAt: string;
}

interface PhotoCounts {
  total: number;
  uploading: number;
  queued: number;
  processing: number;
  ready: number;
  archived: number;
  failed: number;
}

interface ActiveUpload {
  localId: string;
  filename: string;
  sizeLabel: string;
  progress: number;
  message: string;
  error?: string;
}

type AdminTab = "upload" | "photos" | "albums" | "camera";

function formatMb(bytes: number | null): string {
  if (!bytes) return "—";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function statusBadge(status: PhotoStatus) {
  switch (status) {
    case "READY":
      return {
        label: "● PRONTO",
        cls: "text-emerald-400 border-emerald-500/30 bg-emerald-500/10",
      };
    case "ARCHIVED":
      return {
        label: "◫ ARQUIVADA",
        cls: "text-zinc-400 border-zinc-600/60 bg-zinc-800/60",
      };
    case "PROCESSING":
      return {
        label: "◐ PROCESSANDO NO WORKER",
        cls: "text-[var(--color-accent-primary)] border-[var(--color-accent-primary)]/40 bg-[var(--color-accent-primary)]/10",
      };
    case "QUEUED":
      return {
        label: "◷ NA FILA (RODE worker:once)",
        cls: "text-amber-400 border-amber-500/30 bg-amber-500/10",
      };
    case "FAILED":
      return {
        label: "✕ FALHOU",
        cls: "text-red-400 border-red-500/30 bg-red-500/10",
      };
    default:
      return {
        label: "↑ ENVIANDO",
        cls: "text-zinc-300 border-zinc-600 bg-zinc-800/50",
      };
  }
}

export default function AdminPage() {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>("upload");
  const [photos, setPhotos] = useState<AdminPhoto[]>([]);
  const [counts, setCounts] = useState<PhotoCounts>({
    total: 0,
    uploading: 0,
    queued: 0,
    processing: 0,
    ready: 0,
    archived: 0,
    failed: 0,
  });
  const [photoFilter, setPhotoFilter] = useState<"all" | "ready" | "archived">(
    "all"
  );
  const [togglingArchiveId, setTogglingArchiveId] = useState<string | null>(
    null
  );
  const [albums, setAlbums] = useState<AdminAlbum[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeUploads, setActiveUploads] = useState<ActiveUpload[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  // Edit photo state
  const [editingPhoto, setEditingPhoto] = useState<AdminPhoto | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editCaption, setEditCaption] = useState("");
  const [editTags, setEditTags] = useState("");
  const [editAlbumIds, setEditAlbumIds] = useState<string[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  // Create album state
  const [newAlbumTitle, setNewAlbumTitle] = useState("");
  const [newAlbumDesc, setNewAlbumDesc] = useState("");
  const [creatingAlbum, setCreatingAlbum] = useState(false);

  // Album photo picker state
  const [managingAlbum, setManagingAlbum] = useState<AdminAlbum | null>(null);
  const [albumSelectedIds, setAlbumSelectedIds] = useState<string[]>([]);
  const [savingAlbumPhotos, setSavingAlbumPhotos] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [pRes, aRes] = await Promise.all([
        fetch("/api/admin/photos", { cache: "no-store" }),
        fetch("/api/admin/albums", { cache: "no-store" }),
      ]);

      if (pRes.status === 401 || aRes.status === 401) {
        router.push("/admin/login");
        return;
      }

      if (pRes.ok) {
        const pData = (await pRes.json()) as {
          counts: PhotoCounts;
          photos: AdminPhoto[];
        };
        setCounts(pData.counts);
        setPhotos(pData.photos);
      }
      if (aRes.ok) {
        const aData = (await aRes.json()) as { albums: AdminAlbum[] };
        setAlbums(aData.albums);
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Auto-poll every 3s while there are QUEUED or PROCESSING items
  useEffect(() => {
    if (counts.queued === 0 && counts.processing === 0) return;
    const id = setInterval(() => {
      void loadData();
    }, 3000);
    return () => clearInterval(id);
  }, [counts.queued, counts.processing, loadData]);

  const handleLogout = async () => {
    await fetch("/api/admin/auth", { method: "DELETE" });
    router.push("/admin/login");
    router.refresh();
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    const fileList = Array.from(files);
    const localIds = fileList.map(() => crypto.randomUUID());

    // 1. Pre-compute SHA-256 for the whole batch in parallel (~15ms/photo)
    setActiveUploads((prev) => [
      ...fileList.map((file, idx) => ({
        localId: localIds[idx]!,
        filename: file.name,
        sizeLabel: formatMb(file.size),
        progress: 6,
        message: "Verificando duplicatas (SHA-256)...",
      })),
      ...prev,
    ]);

    const shaList = await Promise.all(
      fileList.map((file) => computeFileSha256(file))
    );

    // Track hashes already seen inside this same drag-and-drop batch
    const seenInBatch = new Set<string>();
    const checkItems = fileList.map((file, idx) => ({
      localId: localIds[idx]!,
      filename: file.name,
      contentHash: shaList[idx]!,
    }));

    const duplicateMap = new Map<string, { title: string }>();
    try {
      const checkRes = await fetch("/api/admin/uploads/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: checkItems }),
      });
      if (checkRes.ok) {
        const checkData = (await checkRes.json()) as {
          results: {
            localId: string;
            status: "unique" | "exact_duplicate" | "visual_duplicate";
            match: { title: string } | null;
          }[];
        };
        for (const r of checkData.results) {
          if (r.status === "exact_duplicate" && r.match) {
            duplicateMap.set(r.localId, r.match);
          }
        }
      }
    } catch {
      // Server still enforces unique content_hash on prepare-browser
    }

    for (let fileIdx = 0; fileIdx < fileList.length; fileIdx++) {
      const file = fileList[fileIdx]!;
      const localId = localIds[fileIdx]!;
      const fileSha = shaList[fileIdx]!;

      const updateUpload = (message: string, progress: number, error?: string) =>
        setActiveUploads((prev) =>
          prev.map((u) =>
            u.localId === localId ? { ...u, message, progress, error } : u
          )
        );

      const existingMatch = duplicateMap.get(localId);
      if (existingMatch) {
        updateUpload(
          `Ignorada (já existe no acervo como "${existingMatch.title}")`,
          100,
          "Duplicata"
        );
        continue;
      }

      if (seenInBatch.has(fileSha)) {
        updateUpload("Ignorada (duplicada neste mesmo envio)", 100, "Duplicata");
        continue;
      }
      seenInBatch.add(fileSha);

      try {
        // 2. Full EXIF, SHA-256, dHash, OKLCH, RGB Histogram, ThumbHash & variant encoding in browser
        const processed = await processPhotoInBrowser(
          file,
          (stage, pct) => {
            updateUpload(stage, pct);
          },
          fileSha
        );

        // 2b. Perceptual dHash near-duplicate warning
        try {
          const visRes = await fetch("/api/admin/uploads/check", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              items: [
                {
                  localId,
                  filename: file.name,
                  contentHash: processed.contentHash,
                  perceptualHash: processed.perceptualHash,
                },
              ],
            }),
          });
          if (visRes.ok) {
            const visData = (await visRes.json()) as {
              results: {
                status: string;
                match: { title: string } | null;
              }[];
            };
            const first = visData.results[0];
            if (first?.status === "visual_duplicate" && first.match) {
              const proceed = window.confirm(
                `"${file.name}" parece muito similar a "${first.match.title}" (já no acervo). Deseja enviar mesmo assim?`
              );
              if (!proceed) {
                updateUpload(
                  `Cancelada (parecida com "${first.match.title}")`,
                  100,
                  "Cancelada"
                );
                continue;
              }
            }
          }
        } catch {
          // Non-blocking perceptual check
        }

        // 3. Request presigned PUT URLs (content-addressed by SHA-256)
        updateUpload("Gerando links seguros do R2...", 58);
        const prepRes = await fetch("/api/admin/uploads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "prepare-browser",
            filename: file.name,
            fileSize: processed.fileSizeBytes,
            contentHash: processed.contentHash,
            perceptualHash: processed.perceptualHash,
          }),
        });

        if (!prepRes.ok) {
          const errBody = (await prepRes.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(errBody.error ?? "Falha ao preparar upload no R2");
        }

        const { photoId, keys, uploadUrls } = (await prepRes.json()) as {
          photoId: string;
          keys: {
            downloadFullKey: string;
            download4kKey: string;
            downloadWebKey: string;
            webp640: string;
            webp960: string;
            webp1280: string;
            webp2400: string;
          };
          uploadUrls: {
            original: string;
            download4k: string;
            downloadWeb: string;
            webp640: string;
            webp960: string;
            webp1280: string;
            webp2400: string;
          };
        };

        // 4. Upload all 7 processed blobs directly from browser to Cloudflare R2
        updateUpload("Enviando variantes direto para o R2...", 70);
        const uploads: Array<{ url: string; blob: Blob; contentType: string }> =
          [
            {
              url: uploadUrls.original,
              blob: processed.blobs.original,
              contentType: "image/jpeg",
            },
            {
              url: uploadUrls.download4k,
              blob: processed.blobs.download4k,
              contentType: "image/jpeg",
            },
            {
              url: uploadUrls.downloadWeb,
              blob: processed.blobs.downloadWeb,
              contentType: "image/jpeg",
            },
            {
              url: uploadUrls.webp2400,
              blob: processed.blobs.webp2400,
              contentType: "image/webp",
            },
            {
              url: uploadUrls.webp1280,
              blob: processed.blobs.webp1280,
              contentType: "image/webp",
            },
            {
              url: uploadUrls.webp960,
              blob: processed.blobs.webp960,
              contentType: "image/webp",
            },
            {
              url: uploadUrls.webp640,
              blob: processed.blobs.webp640,
              contentType: "image/webp",
            },
          ];

        let doneCount = 0;
        await Promise.all(
          uploads.map(async ({ url, blob, contentType }) => {
            const putRes = await fetch(url, {
              method: "PUT",
              headers: { "Content-Type": contentType },
              body: blob,
            });
            if (!putRes.ok) {
              throw new Error(`Falha no envio ao R2 (HTTP ${putRes.status})`);
            }
            doneCount++;
            updateUpload(
              `Enviando ao R2 (${doneCount}/${uploads.length})...`,
              70 + Math.round((doneCount / uploads.length) * 22)
            );
          })
        );

        // 5. Publish immediately as READY in Supabase!
        updateUpload("Publicando no portfólio...", 95);
        const pubRes = await fetch("/api/admin/uploads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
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
          const errBody = (await pubRes.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(errBody.error ?? "Falha ao publicar foto");
        }

        setActiveUploads((prev) => prev.filter((u) => u.localId !== localId));
        await loadData();
      } catch (err) {
        const message = err instanceof Error ? err.message : "Erro no upload";
        updateUpload(message, 100, message);
      }
    }
  };

  const openEditor = (photo: AdminPhoto) => {
    setEditingPhoto(photo);
    setEditTitle(photo.title);
    setEditCaption(photo.aiCaption ?? "");
    setEditTags(photo.aiTags.join(", "));
    setEditAlbumIds(photo.albums.map((a) => a.id));
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingPhoto) return;
    setSavingEdit(true);

    try {
      const tags = editTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const res = await fetch(`/api/admin/photos/${editingPhoto.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle,
          aiCaption: editCaption || null,
          aiTags: tags,
          albumIds: editAlbumIds,
        }),
      });
      if (res.ok) {
        setEditingPhoto(null);
        await loadData();
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleRequeue = async (photoId: string) => {
    await fetch(`/api/admin/photos/${photoId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requeue: true }),
    });
    await loadData();
  };

  const handleToggleArchive = async (photo: AdminPhoto) => {
    setTogglingArchiveId(photo.id);
    try {
      const nextArchived = photo.status !== "ARCHIVED";
      const res = await fetch(`/api/admin/photos/${photo.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archived: nextArchived }),
      });
      if (res.ok) {
        await loadData();
      }
    } finally {
      setTogglingArchiveId(null);
    }
  };

  const handleDeletePhoto = async (photo: AdminPhoto) => {
    if (
      !window.confirm(
        `Excluir "${photo.title}" permanentemente do banco e do storage R2?`
      )
    ) {
      return;
    }
    await fetch(`/api/admin/photos/${photo.id}`, { method: "DELETE" });
    if (editingPhoto?.id === photo.id) setEditingPhoto(null);
    await loadData();
  };

  const handleCreateAlbum = async (e: FormEvent) => {
    e.preventDefault();
    if (!newAlbumTitle.trim()) return;
    setCreatingAlbum(true);
    try {
      const res = await fetch("/api/admin/albums", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newAlbumTitle,
          description: newAlbumDesc,
        }),
      });
      if (res.ok) {
        setNewAlbumTitle("");
        setNewAlbumDesc("");
        await loadData();
      }
    } finally {
      setCreatingAlbum(false);
    }
  };

  const handleAlbumCoverChange = async (
    albumId: string,
    coverPhotoId: string
  ) => {
    await fetch(`/api/admin/albums/${albumId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ coverPhotoId: coverPhotoId || null }),
    });
    await loadData();
  };

  const handleAlbumSlideshowInterval = async (
    albumId: string,
    seconds: number
  ) => {
    await fetch(`/api/admin/albums/${albumId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slideshowIntervalSec: seconds }),
    });
    await loadData();
  };

  const handleDeleteAlbum = async (album: AdminAlbum) => {
    if (
      !window.confirm(
        `Remover o álbum "${album.title}"? (As fotografias não serão excluídas.)`
      )
    ) {
      return;
    }
    await fetch(`/api/admin/albums/${album.id}`, { method: "DELETE" });
    await loadData();
  };

  const openAlbumPhotoPicker = (album: AdminAlbum) => {
    setManagingAlbum(album);
    setAlbumSelectedIds(album.photoIds ?? []);
  };

  const togglePhotoInAlbum = (photoId: string) => {
    setAlbumSelectedIds((prev) =>
      prev.includes(photoId)
        ? prev.filter((id) => id !== photoId)
        : [...prev, photoId]
    );
  };

  const handleSaveAlbumPhotos = async () => {
    if (!managingAlbum) return;
    setSavingAlbumPhotos(true);
    try {
      // Order saved IDs by most recently uploaded first
      const orderedIds = readyPhotos
        .filter((p) => albumSelectedIds.includes(p.id))
        .map((p) => p.id);

      const res = await fetch(`/api/admin/albums/${managingAlbum.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photoIds: orderedIds }),
      });
      if (res.ok) {
        setManagingAlbum(null);
        await loadData();
      }
    } finally {
      setSavingAlbumPhotos(false);
    }
  };

  const readyPhotos = [...photos]
    .filter((p) => p.status === "READY")
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  const queuePhotos = photos.filter(
    (p) => p.status !== "READY" && p.status !== "ARCHIVED"
  );
  const filteredPhotos = photos.filter((p) => {
    if (photoFilter === "ready") return p.status === "READY";
    if (photoFilter === "archived") return p.status === "ARCHIVED";
    return true;
  });

  return (
    <div className="flex min-h-screen bg-[var(--color-bg-canvas)]">
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-6 md:flex">
        <div className="space-y-8">
          <div>
            <p className="font-serif text-2xl text-[var(--color-text-primary)]">
              José Alencar
            </p>
            <p className="mt-1 text-[10px] font-semibold tracking-[0.14em] text-[var(--color-accent-primary)] uppercase">
              Studio · Admin Privado
            </p>
          </div>

          <nav className="space-y-1.5 text-sm">
            {(
              [
                [
                  "upload",
                  `↑ Upload & Fila (${counts.queued + counts.processing})`,
                ],
                ["photos", `⊞ Todas as Fotos (${counts.total})`],
                ["albums", `◫ Álbuns & Séries (${albums.length})`],
                ["camera", "⎋ Auto-Sync Mac"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`block w-full cursor-pointer rounded-lg px-3.5 py-2.5 text-left transition ${
                  tab === key
                    ? "border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)]"
                    : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-elevated)]"
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>

        <div className="space-y-3">
          <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-4 font-mono text-xs">
            <p className="text-[10px] text-[var(--color-text-muted)] uppercase">
              Cloudflare R2 · Egress $0
            </p>
            <p className="mt-1.5 text-[var(--color-text-primary)]">
              {counts.ready} prontas · {counts.archived} arquivadas
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
              Processamento direto no navegador
            </p>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--color-border-subtle)] px-3 py-2 text-xs text-[var(--color-text-secondary)] transition hover:border-red-500/40 hover:text-red-400"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sair do Studio</span>
          </button>
        </div>
      </aside>

      <main className="flex-1 space-y-8 p-6 md:p-12">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.12em] text-[var(--color-accent-primary)] uppercase">
              {tab === "upload"
                ? "Ingestão & Pipeline Assíncrono"
                : tab === "photos"
                  ? "Curadoria & Metadados"
                  : tab === "albums"
                    ? "Coleções Narrativas"
                    : "Agente Nativo · USB PTP"}
            </p>
            <h1 className="mt-1 font-serif text-4xl text-[var(--color-text-primary)]">
              {tab === "upload"
                ? "Enviar Novas Fotografias"
                : tab === "photos"
                  ? "Todas as Fotografias"
                  : tab === "albums"
                    ? "Álbuns & Séries"
                    : "Auto-Sync da Câmera"}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void loadData()}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 py-2 font-mono text-xs text-[var(--color-text-secondary)] hover:border-[var(--color-accent-primary)]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Atualizar</span>
            </button>
            <Link
              href="/"
              className="text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
            >
              ← Ver Portfólio
            </Link>
          </div>
        </div>

        {/* Mobile Tab Switcher + Logout */}
        <div className="flex items-center justify-between gap-2 md:hidden">
          <div className="flex flex-1 gap-1.5">
            {(["upload", "photos", "albums", "camera"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`flex-1 rounded-lg border px-2.5 py-2 text-xs font-medium transition active:scale-95 ${
                  tab === t
                    ? "border-[var(--color-accent-primary)] bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)]"
                    : "border-[var(--color-border-subtle)] text-[var(--color-text-secondary)]"
                }`}
              >
                {t === "upload"
                  ? "Upload"
                  : t === "photos"
                    ? `Fotos (${counts.total})`
                    : t === "albums"
                      ? `Álbuns (${albums.length})`
                      : "Câmera"}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sair do Studio"
            className="rounded-lg border border-[var(--color-border-subtle)] p-2 text-[var(--color-text-secondary)]"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>

        <CameraSyncLiveBanner onRefresh={loadData} />

        {tab === "upload" && (
          <>
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                void handleFiles(e.dataTransfer.files);
              }}
              className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-12 text-center transition ${
                isDragging
                  ? "border-[var(--color-accent-primary)] bg-[var(--color-bg-elevated)]"
                  : "border-[var(--color-accent-primary)]/60 bg-[var(--color-bg-surface)] hover:border-[var(--color-accent-primary)]"
              }`}
            >
              <UploadCloud className="h-9 w-9 text-[var(--color-accent-primary)]" />
              <p className="text-lg font-medium text-[var(--color-text-primary)]">
                Arraste arquivos JPEG ou PNG em alta resolução aqui
              </p>
              <p className="text-sm text-[var(--color-text-secondary)]">
                EXIF, cores, histograma RGB e versões WebP/4K são gerados
                automaticamente no navegador e publicados direto no R2
              </p>
              <span className="font-mono text-xs text-[var(--color-accent-primary)]">
                Selecionar arquivos do computador
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png"
                multiple
                className="hidden"
                onChange={(e) => void handleFiles(e.target.files)}
              />
            </label>

            {activeUploads.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-[11px] font-semibold tracking-[0.08em] text-[var(--color-text-muted)] uppercase">
                  Enviando agora para o R2
                </h2>
                {activeUploads.map((u) => (
                  <div
                    key={u.localId}
                    className="space-y-2 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4"
                  >
                    <div className="flex items-center justify-between text-sm">
                      <span>
                        {u.filename} ·{" "}
                        <span className="text-[var(--color-text-muted)]">
                          {u.sizeLabel}
                        </span>
                      </span>
                      <span
                        className={`font-mono text-xs ${
                          u.error
                            ? "text-red-400"
                            : "text-[var(--color-accent-primary)]"
                        }`}
                      >
                        {u.message}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-bg-canvas)]">
                      <div
                        className={`h-full rounded-full transition-all ${
                          u.error
                            ? "bg-red-500"
                            : "bg-[var(--color-accent-primary)]"
                        }`}
                        style={{ width: `${u.progress}%` }}
                      />
                    </div>
                  </div>
                ))}
              </section>
            )}

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[11px] font-semibold tracking-[0.08em] text-[var(--color-text-muted)] uppercase">
                  Status das Fotografias
                </h2>
                <span className="font-mono text-xs text-[var(--color-accent-primary)]">
                  {counts.ready} publicadas · {counts.queued + counts.processing}{" "}
                  pendentes
                </span>
              </div>

              {counts.queued > 0 && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 font-mono text-xs text-amber-300">
                  Há {counts.queued} foto(s) antiga(s) aguardando na fila. Você
                  pode excluí-las e reenviar direto por aqui (agora o
                  processamento é 100% automático no navegador!) ou rodar{" "}
                  <code className="rounded bg-black/40 px-1.5 py-0.5 text-amber-200">
                    npm run worker:once
                  </code>
                  .
                </div>
              )}

              {loading ? (
                <p className="text-sm text-[var(--color-text-muted)]">
                  Carregando fila...
                </p>
              ) : queuePhotos.length === 0 ? (
                <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-6 text-sm text-[var(--color-text-secondary)]">
                  Nenhuma foto pendente na fila. Todas as {counts.ready}{" "}
                  fotografias processadas estão disponíveis na aba{" "}
                  <button
                    type="button"
                    onClick={() => setTab("photos")}
                    className="cursor-pointer text-[var(--color-accent-primary)] underline"
                  >
                    Todas as Fotos
                  </button>
                  .
                </div>
              ) : (
                queuePhotos.map((item) => {
                  const badge = statusBadge(item.status);
                  return (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4"
                    >
                      <div className="space-y-1">
                        <p className="text-sm text-[var(--color-text-primary)]">
                          {item.originalFilename ?? item.title} ·{" "}
                          <span className="font-mono text-xs text-[var(--color-text-muted)]">
                            {formatMb(item.fileSizeBytes)}
                          </span>
                        </p>
                        <p className="font-mono text-[11px] text-[var(--color-text-muted)]">
                          ID: {item.id}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full border px-3 py-1 font-mono text-[11px] ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                        {item.status === "FAILED" && (
                          <button
                            type="button"
                            onClick={() => void handleRequeue(item.id)}
                            className="flex cursor-pointer items-center gap-1 rounded-md border border-[var(--color-border-subtle)] px-2.5 py-1 font-mono text-xs text-[var(--color-text-secondary)] hover:border-[var(--color-accent-primary)]"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Reprocessar</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeletePhoto(item)}
                          aria-label="Excluir foto"
                          className="cursor-pointer rounded-md border border-[var(--color-border-subtle)] p-1.5 text-[var(--color-text-muted)] hover:border-red-500/40 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </section>
          </>
        )}

        {tab === "photos" && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["all", `Todas (${counts.total})`],
                    ["ready", `Publicadas (${counts.ready})`],
                    ["archived", `Arquivadas (${counts.archived})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPhotoFilter(key)}
                    className={`cursor-pointer rounded-full border px-3.5 py-1.5 font-mono text-xs transition ${
                      photoFilter === key
                        ? "border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)]/15 text-[var(--color-accent-primary)]"
                        : "border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {photoFilter === "archived" && counts.archived > 0 && (
                <p className="text-xs text-[var(--color-text-muted)]">
                  Fotos arquivadas ficam ocultas do portfólio público e não são
                  reenviadas pela câmera.
                </p>
              )}
            </div>

            {filteredPhotos.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-12 text-center text-sm text-[var(--color-text-secondary)]">
                {photoFilter === "archived"
                  ? "Nenhuma fotografia arquivada."
                  : photoFilter === "ready"
                    ? "Nenhuma fotografia publicada no momento."
                    : "Nenhuma fotografia no acervo ainda."}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {filteredPhotos.map((photo) => {
                  const badge = statusBadge(photo.status);
                  const isArchived = photo.status === "ARCHIVED";
                  return (
                    <div
                      key={photo.id}
                      className={`flex gap-4 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4 transition ${
                        isArchived ? "opacity-75" : ""
                      }`}
                    >
                      <div
                        className="h-24 w-24 shrink-0 overflow-hidden rounded border border-[var(--color-border-subtle)]"
                        style={{
                          backgroundColor: photo.dominantHex ?? "#1A1A1E",
                        }}
                      >
                        {photo.previewUrl && (
                          <img
                            src={photo.previewUrl}
                            alt={photo.title}
                            className={`h-full w-full object-cover ${
                              isArchived ? "grayscale-[40%]" : ""
                            }`}
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[var(--color-text-primary)]">
                              {photo.title}
                            </p>
                            <p className="font-mono text-[11px] text-[var(--color-text-muted)]">
                              {photo.width && photo.height
                                ? `${photo.width}×${photo.height}`
                                : "—"}{" "}
                              · {formatMb(photo.fileSizeBytes)}
                              {photo.luminance !== null
                                ? ` · L ${photo.luminance.toFixed(2)}`
                                : ""}
                              {` · ${photo.downloadCount} dl`}
                            </p>
                          </div>

                          <span
                            className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10px] ${badge.cls}`}
                          >
                            {isArchived ? "ARQUIVADA" : photo.status}
                          </span>
                        </div>

                        {photo.aiTags.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {photo.aiTags.slice(0, 5).map((tag) => (
                              <span
                                key={tag}
                                className="rounded bg-[var(--color-bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-text-secondary)]"
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => openEditor(photo)}
                            className="flex cursor-pointer items-center gap-1 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] px-2.5 py-1 text-xs text-[var(--color-text-primary)] hover:border-[var(--color-accent-primary)]"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>Editar</span>
                          </button>
                          {(photo.status === "READY" || isArchived) && (
                            <button
                              type="button"
                              disabled={togglingArchiveId === photo.id}
                              onClick={() => void handleToggleArchive(photo)}
                              className={`flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-xs transition disabled:opacity-50 ${
                                isArchived
                                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20"
                                  : "border-[var(--color-border-subtle)] text-[var(--color-text-secondary)] hover:border-amber-500/40 hover:text-amber-300"
                              }`}
                            >
                              {isArchived ? (
                                <>
                                  <ArchiveRestore className="h-3 w-3" />
                                  <span>Restaurar</span>
                                </>
                              ) : (
                                <>
                                  <Archive className="h-3 w-3" />
                                  <span>Arquivar</span>
                                </>
                              )}
                            </button>
                          )}
                          {photo.status === "READY" && (
                            <Link
                              href={`/foto/${photo.slug}`}
                              className="rounded-md border border-[var(--color-border-subtle)] px-2.5 py-1 text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                            >
                              Abrir
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDeletePhoto(photo)}
                            className="ml-auto flex cursor-pointer items-center gap-1 rounded-md border border-[var(--color-border-subtle)] px-2.5 py-1 text-xs text-[var(--color-text-muted)] hover:border-red-500/40 hover:text-red-400"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Excluir</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {tab === "albums" && (
          <section className="space-y-8">
            <form
              onSubmit={handleCreateAlbum}
              className="space-y-4 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-6"
            >
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--color-text-primary)]">
                <FolderPlus className="h-4 w-4 text-[var(--color-accent-primary)]" />
                <span>Criar novo álbum / série</span>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <input
                  type="text"
                  required
                  value={newAlbumTitle}
                  onChange={(e) => setNewAlbumTitle(e.target.value)}
                  placeholder="Título da série (ex: Noturnos em São Paulo)"
                  className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-primary)] focus:outline-none"
                />
                <input
                  type="text"
                  value={newAlbumDesc}
                  onChange={(e) => setNewAlbumDesc(e.target.value)}
                  placeholder="Descrição curta (opcional)"
                  className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-primary)] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={creatingAlbum}
                className="cursor-pointer rounded-lg bg-[var(--color-accent-primary)] px-4 py-2.5 text-sm font-semibold text-black transition hover:opacity-90 disabled:opacity-60"
              >
                {creatingAlbum ? "Criando..." : "Criar Álbum"}
              </button>
            </form>

            <div className="space-y-3">
              {albums.length === 0 ? (
                <p className="text-sm text-[var(--color-text-secondary)]">
                  Nenhum álbum criado ainda.
                </p>
              ) : (
                albums.map((album) => (
                  <div
                    key={album.id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-5 md:flex-row md:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-3">
                        <h3 className="font-serif text-2xl text-[var(--color-text-primary)]">
                          {album.title}
                        </h3>
                        <span className="font-mono text-xs text-[var(--color-accent-primary)]">
                          {album.photoCount} foto(s)
                        </span>
                      </div>
                      {album.description && (
                        <p className="text-sm text-[var(--color-text-secondary)]">
                          {album.description}
                        </p>
                      )}
                      <p className="font-mono text-[11px] text-[var(--color-text-muted)]">
                        /albuns/{album.slug}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openAlbumPhotoPicker(album)}
                        className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--color-accent-primary)] px-3.5 py-2 text-xs font-semibold text-black transition hover:opacity-90"
                      >
                        <Images className="h-3.5 w-3.5" />
                        <span>Selecionar Fotos ({album.photoCount})</span>
                      </button>

                      <select
                        value={album.coverPhotoId ?? ""}
                        onChange={(e) =>
                          void handleAlbumCoverChange(album.id, e.target.value)
                        }
                        aria-label={`Capa do álbum ${album.title}`}
                        className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] px-3 py-2 font-mono text-xs text-[var(--color-text-secondary)]"
                      >
                        <option value="">Capa automática (1ª foto)</option>
                        {readyPhotos.map((p) => (
                          <option key={p.id} value={p.id}>
                            Capa: {p.title}
                          </option>
                        ))}
                      </select>

                      <select
                        value={album.slideshowIntervalSec ?? 5}
                        onChange={(e) =>
                          void handleAlbumSlideshowInterval(
                            album.id,
                            Number(e.target.value)
                          )
                        }
                        aria-label={`Tempo do slideshow do álbum ${album.title}`}
                        className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] px-3 py-2 font-mono text-xs text-[var(--color-text-secondary)]"
                      >
                        {[3, 5, 8, 10, 15, 30].map((sec) => (
                          <option key={sec} value={sec}>
                            Slideshow: {sec}s
                          </option>
                        ))}
                      </select>

                      <Link
                        href={`/albuns/${album.slug}/tela-cheia`}
                        className="rounded-lg border border-[var(--color-border-subtle)] px-3 py-2 text-xs text-[var(--color-accent-primary)] hover:border-[var(--color-accent-primary)]"
                      >
                        Tela cheia
                      </Link>

                      <Link
                        href={`/albuns/${album.slug}`}
                        className="rounded-lg border border-[var(--color-border-subtle)] px-3 py-2 text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                      >
                        Abrir
                      </Link>

                      <button
                        type="button"
                        onClick={() => void handleDeleteAlbum(album)}
                        className="flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--color-border-subtle)] px-3 py-2 text-xs text-[var(--color-text-muted)] hover:border-red-500/40 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remover</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {tab === "camera" && <CameraSyncPanel />}
      </main>

      {/* Inline Photo Edit Modal */}
      {editingPhoto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg space-y-5 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-3xl text-[var(--color-text-primary)]">
                Editar Fotografia
              </h2>
              <button
                type="button"
                onClick={() => setEditingPhoto(null)}
                className="cursor-pointer text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block font-mono text-xs text-[var(--color-text-muted)] uppercase">
                Título
              </label>
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-accent-primary)] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block font-mono text-xs text-[var(--color-text-muted)] uppercase">
                Legenda / Descrição
              </label>
              <textarea
                rows={3}
                value={editCaption}
                onChange={(e) => setEditCaption(e.target.value)}
                className="w-full rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-accent-primary)] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block font-mono text-xs text-[var(--color-text-muted)] uppercase">
                Tags (separadas por vírgula)
              </label>
              <input
                type="text"
                value={editTags}
                onChange={(e) => setEditTags(e.target.value)}
                placeholder="noturno, chuva, reflexos, 35mm"
                className="w-full rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] px-3.5 py-2.5 font-mono text-xs text-[var(--color-text-primary)] focus:border-[var(--color-accent-primary)] focus:outline-none"
              />
            </div>

            {albums.length > 0 && (
              <div className="space-y-2">
                <label className="block font-mono text-xs text-[var(--color-text-muted)] uppercase">
                  Álbuns vinculados
                </label>
                <div className="flex flex-wrap gap-2">
                  {albums.map((alb) => {
                    const checked = editAlbumIds.includes(alb.id);
                    return (
                      <button
                        key={alb.id}
                        type="button"
                        onClick={() =>
                          setEditAlbumIds((prev) =>
                            checked
                              ? prev.filter((id) => id !== alb.id)
                              : [...prev, alb.id]
                          )
                        }
                        className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition ${
                          checked
                            ? "border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)]/15 text-[var(--color-accent-primary)]"
                            : "border-[var(--color-border-subtle)] text-[var(--color-text-secondary)]"
                        }`}
                      >
                        {checked && <Check className="h-3 w-3" />}
                        <span>{alb.title}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingPhoto(null)}
                className="cursor-pointer rounded-lg border border-[var(--color-border-subtle)] px-4 py-2 text-sm text-[var(--color-text-secondary)]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="cursor-pointer rounded-lg bg-[var(--color-accent-primary)] px-5 py-2 text-sm font-semibold text-black disabled:opacity-60"
              >
                {savingEdit ? "Salvando..." : "Salvar Alterações"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Visual Album Photo Picker Modal (ordered newest uploaded first, multi-album supported) */}
      {managingAlbum && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] px-6 py-4">
              <div>
                <p className="font-mono text-[11px] text-[var(--color-accent-primary)] uppercase">
                  Selecionar fotos · mais recentes primeiro
                </p>
                <h2 className="font-serif text-3xl text-[var(--color-text-primary)]">
                  {managingAlbum.title}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setAlbumSelectedIds(readyPhotos.map((p) => p.id))
                  }
                  className="cursor-pointer rounded-md border border-[var(--color-border-subtle)] px-2.5 py-1.5 font-mono text-xs text-[var(--color-text-secondary)] hover:border-[var(--color-accent-primary)]"
                >
                  Todas
                </button>
                <button
                  type="button"
                  onClick={() => setAlbumSelectedIds([])}
                  className="cursor-pointer rounded-md border border-[var(--color-border-subtle)] px-2.5 py-1.5 font-mono text-xs text-[var(--color-text-secondary)] hover:border-[var(--color-accent-primary)]"
                >
                  Limpar
                </button>
                <button
                  type="button"
                  onClick={() => setManagingAlbum(null)}
                  className="ml-2 cursor-pointer text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {readyPhotos.length === 0 ? (
                <p className="py-12 text-center text-sm text-[var(--color-text-secondary)]">
                  Nenhuma fotografia publicada ainda. Envie fotos na aba Upload
                  primeiro.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                  {readyPhotos.map((photo) => {
                    const selected = albumSelectedIds.includes(photo.id);
                    const otherAlbums = photo.albums.filter(
                      (a) => a.id !== managingAlbum.id
                    );

                    return (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={() => togglePhotoInAlbum(photo.id)}
                        className={`group relative cursor-pointer overflow-hidden rounded-lg border-2 text-left transition ${
                          selected
                            ? "border-[var(--color-accent-primary)] ring-2 ring-[var(--color-accent-primary)]/30"
                            : "border-[var(--color-border-subtle)] hover:border-[var(--color-text-muted)]"
                        }`}
                      >
                        <div
                          className="relative aspect-[4/5] w-full overflow-hidden"
                          style={{
                            backgroundColor: photo.dominantHex ?? "#1A1A1E",
                          }}
                        >
                          {photo.previewUrl && (
                            <img
                              src={photo.previewUrl}
                              alt={photo.title}
                              className="h-full w-full object-cover"
                            />
                          )}
                          <div
                            className={`absolute top-2.5 right-2.5 flex h-6 w-6 items-center justify-center rounded-full border transition ${
                              selected
                                ? "border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)] text-black"
                                : "border-white/50 bg-black/50 text-transparent"
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" />
                          </div>
                        </div>

                        <div className="space-y-1 bg-[var(--color-bg-elevated)] p-2.5">
                          <p className="truncate text-xs font-medium text-[var(--color-text-primary)]">
                            {photo.title}
                          </p>
                          {otherAlbums.length > 0 && (
                            <p className="truncate font-mono text-[10px] text-[var(--color-text-muted)]">
                              Também em:{" "}
                              {otherAlbums.map((a) => a.title).join(", ")}
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[var(--color-border-subtle)] px-6 py-4">
              <span className="font-mono text-xs text-[var(--color-text-secondary)]">
                {albumSelectedIds.length} foto(s) selecionada(s) · uma foto pode
                estar em vários álbuns
              </span>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setManagingAlbum(null)}
                  className="cursor-pointer rounded-lg border border-[var(--color-border-subtle)] px-4 py-2 text-sm text-[var(--color-text-secondary)]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={savingAlbumPhotos}
                  onClick={() => void handleSaveAlbumPhotos()}
                  className="cursor-pointer rounded-lg bg-[var(--color-accent-primary)] px-5 py-2 text-sm font-semibold text-black disabled:opacity-60"
                >
                  {savingAlbumPhotos ? "Salvando..." : "Salvar Seleção"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
