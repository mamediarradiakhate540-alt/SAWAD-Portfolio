import * as tus from "tus-js-client";
import {
  createAdminProjectMedia,
  replaceAdminProjectMedia,
  type AdminMediaBucketResult,
  type AdminProjectMedia,
} from "./admin-project-functions";
import { getSupabaseBrowserClient } from "./browser";
import {
  getPortfolioMediaKind,
  PORTFOLIO_MEDIA_BUCKET,
  RESUMABLE_UPLOAD_CHUNK_BYTES,
  STANDARD_UPLOAD_LIMIT_BYTES,
  createPortfolioObjectPath,
  createPortfolioSiteAssetUploadTarget,
  type PortfolioSiteAssetField,
  validatePortfolioMediaFile,
  validatePortfolioSiteAssetFile,
} from "./media-storage";
import type { LocalizedText } from "@/lib/portfolio";

type UploadProgress = (percentage: number) => void;

type ProjectMediaRole =
  "cover" | "gallery" | "project_video" | "project_document" | "profile_photo" | "cv";
type BucketUploadConfig = Extract<AdminMediaBucketResult, { ok: true }>;

function getStorageEndpoint(): string {
  const projectUrl = import.meta.env["VITE_SUPABASE_URL"];
  if (!projectUrl) {
    throw new Error("La configuration Supabase côté navigateur est incomplète.");
  }

  const url = new URL(projectUrl);
  if (url.hostname.endsWith(".supabase.co")) {
    url.hostname = url.hostname.replace(/\.supabase\.co$/, ".storage.supabase.co");
  }
  url.pathname = "/storage/v1/upload/resumable";
  url.search = "";
  url.hash = "";
  return url.toString();
}

function getPublicApiKey(): string {
  const key =
    import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] || import.meta.env["VITE_SUPABASE_ANON_KEY"];
  if (!key) {
    throw new Error("La configuration Supabase côté navigateur est incomplète.");
  }
  return key;
}

function resumableUpload(
  file: File,
  objectPath: string,
  accessToken: string,
  onProgress: UploadProgress,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const endpoint = getStorageEndpoint();
    const upload = new tus.Upload(file, {
      endpoint,
      retryDelays: [0, 3000, 5000, 10000, 20000],
      chunkSize: RESUMABLE_UPLOAD_CHUNK_BYTES,
      headers: {
        authorization: `Bearer ${accessToken}`,
        apikey: getPublicApiKey(),
        "x-upsert": "false",
      },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      storeFingerprintForResuming: true,
      fingerprint: async (sourceFile) =>
        `${endpoint}|${objectPath}|${sourceFile.size}|${sourceFile.lastModified}`,
      metadata: {
        bucketName: PORTFOLIO_MEDIA_BUCKET,
        objectName: objectPath,
        contentType: file.type,
        cacheControl: "3600",
      },
      onProgress: (sent, total) => onProgress(Math.round((sent / total) * 100)),
      onError: (error) => reject(error),
      onSuccess: () => {
        onProgress(100);
        resolve();
      },
    });

    void upload
      .findPreviousUploads()
      .then((previousUploads) => {
        const previousUpload = previousUploads[0];
        if (previousUpload) {
          upload.resumeFromPreviousUpload(previousUpload);
        }
        upload.start();
      })
      .catch(reject);
  });
}

export async function uploadPortfolioObject(
  file: File,
  objectPath: string,
  onProgress: UploadProgress,
): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) {
    throw new Error(`La session Supabase n’a pas pu être vérifiée : ${sessionError.message}`);
  }
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) {
    throw new Error("Connectez-vous de nouveau avant le téléversement.");
  }
  const { data: userData, error: userError } = await supabase.auth.getUser(accessToken);
  if (userError || !userData.user) {
    throw new Error(
      userError
        ? `La session Supabase n’est plus valide : ${userError.message}`
        : "La session Supabase n’est plus valide. Connectez-vous de nouveau.",
    );
  }
  const { data: isAdmin, error: adminCheckError } = await supabase.rpc("sawad_is_portfolio_admin");
  if (adminCheckError) {
    throw new Error(
      `Le compte connecté n’a pas pu être vérifié comme administrateur : ${adminCheckError.message}`,
    );
  }
  if (isAdmin !== true) {
    throw new Error("Le compte connecté n’est pas reconnu comme administrateur du portfolio.");
  }

  if (file.size > STANDARD_UPLOAD_LIMIT_BYTES) {
    await resumableUpload(file, objectPath, accessToken, onProgress);
    return;
  }

  const { error } = await supabase.storage.from(PORTFOLIO_MEDIA_BUCKET).upload(objectPath, file, {
    cacheControl: "3600",
    contentType: file.type,
    upsert: false,
  });

  if (error) {
    throw new Error(error.message);
  }
  onProgress(100);
}

export async function removePortfolioObject(objectPath: string): Promise<void> {
  const { error } = await getSupabaseBrowserClient()
    .storage.from(PORTFOLIO_MEDIA_BUCKET)
    .remove([objectPath]);
  if (error) {
    throw new Error(error.message);
  }
}

export async function uploadPortfolioSiteAsset({
  file,
  field,
  bucket,
  onProgress,
}: {
  file: File;
  field: PortfolioSiteAssetField;
  bucket: BucketUploadConfig;
  onProgress: UploadProgress;
}): Promise<string> {
  const validationError = validatePortfolioSiteAssetFile(file, field, bucket.fileSizeLimit);
  if (validationError) throw new Error(validationError);
  if (bucket.allowedMimeTypes && !bucket.allowedMimeTypes.includes(file.type)) {
    throw new Error(
      `Le format ${file.type} n’est pas autorisé dans le bucket privé sawad-portfolio-media.`,
    );
  }

  const { objectPath, reference } = createPortfolioSiteAssetUploadTarget(file);
  await uploadPortfolioObject(file, objectPath, onProgress);
  return reference;
}

function getMediaOperationMessage(code: string, detail?: string): string {
  let message: string;
  if (code === "bucket_missing") {
    message =
      "Le bucket sawad-portfolio-media n’existe pas encore. Créez-le dans Supabase Storage.";
  } else if (code === "bucket_public") {
    message = "Le bucket sawad-portfolio-media doit rester privé.";
  } else if (code === "permission_denied") {
    message =
      "Supabase a refusé cette opération. Vérifiez la session Admin et les politiques Storage.";
  } else if (code === "invalid_input") {
    message = "Les informations du média ne sont pas valides.";
  } else if (code === "not_found") {
    message = "Le projet ou le média n’existe plus.";
  } else {
    message = "L’enregistrement du média a échoué. Vérifiez Storage et les autorisations.";
  }
  return detail ? `${message} Détail Supabase : ${detail}` : message;
}

function validateFileAgainstBucket(
  file: File,
  bucket: BucketUploadConfig,
  expectedKind?: "image" | "video" | "document",
) {
  const validationError = validatePortfolioMediaFile(file, bucket.fileSizeLimit);
  if (validationError) {
    throw new Error(validationError);
  }

  const kind = getPortfolioMediaKind(file.type);
  if (expectedKind && kind !== (expectedKind === "document" ? "pdf" : expectedKind)) {
    throw new Error("Le type de fichier choisi ne correspond pas à cette référence locale.");
  }

  if (bucket.allowedMimeTypes && !bucket.allowedMimeTypes.includes(file.type)) {
    throw new Error(
      `Le type ${file.type} n’est pas autorisé par la configuration du bucket sawad-portfolio-media.`,
    );
  }
  return kind;
}

export async function uploadAndCreateAdminMedia({
  projectId,
  file,
  role,
  sortOrder,
  bucket,
  label,
  altText,
  sourceStaticReferencePath,
  onProgress,
}: {
  projectId: string;
  file: File;
  role: ProjectMediaRole;
  sortOrder: number;
  bucket: BucketUploadConfig;
  label: LocalizedText;
  altText: LocalizedText | null;
  sourceStaticReferencePath?: string;
  onProgress: UploadProgress;
}): Promise<AdminProjectMedia> {
  const kind = validateFileAgainstBucket(
    file,
    bucket,
    sourceStaticReferencePath
      ? role === "project_document"
        ? "document"
        : role === "project_video"
          ? "video"
          : "image"
      : undefined,
  );
  if (
    !kind ||
    (kind === "image" && role !== "cover" && role !== "gallery" && role !== "profile_photo")
  ) {
    throw new Error("Le rôle choisi ne correspond pas au type de média.");
  }
  if (
    (kind === "video" && role !== "project_video") ||
    (kind === "pdf" && role !== "project_document" && role !== "cv")
  ) {
    throw new Error("Le rôle choisi ne correspond pas au type de média.");
  }

  const objectPath = createPortfolioObjectPath(projectId, file.name);
  await uploadPortfolioObject(file, objectPath, onProgress);

  const result = await createAdminProjectMedia({
    data: {
      projectId,
      objectPath,
      kind,
      role,
      label,
      alt_text: altText,
      sort_order: sortOrder,
      is_public: true,
      metadata: {
        original_name: file.name,
        content_type: file.type,
        file_size: file.size,
        ...(sourceStaticReferencePath
          ? { source_static_reference_path: sourceStaticReferencePath }
          : {}),
      },
    },
  });

  if (!result.ok) {
    try {
      await removePortfolioObject(objectPath);
    } catch (cleanupError) {
      const cleanupMessage =
        cleanupError instanceof Error ? ` Nettoyage Storage échoué : ${cleanupError.message}` : "";
      throw new Error(
        `${getMediaOperationMessage(
          result.code,
          "message" in result ? result.message : undefined,
        )}${cleanupMessage}`,
      );
    }
    throw new Error(
      getMediaOperationMessage(result.code, "message" in result ? result.message : undefined),
    );
  }

  return {
    id: result.mediaId,
    object_path: objectPath,
    signed_url: null,
    kind,
    role,
    label,
    alt_text: altText,
    sort_order: sortOrder,
    is_public: true,
    metadata: {
      original_name: file.name,
      content_type: file.type,
      file_size: file.size,
      ...(sourceStaticReferencePath
        ? { source_static_reference_path: sourceStaticReferencePath }
        : {}),
    },
    created_at: null,
    updated_at: null,
  };
}

export async function uploadAndReplaceAdminMedia({
  projectId,
  media,
  file,
  bucket,
  onProgress,
}: {
  projectId: string;
  media: AdminProjectMedia;
  file: File;
  bucket: BucketUploadConfig;
  onProgress: UploadProgress;
}): Promise<{ cleanupPending: boolean }> {
  const kind = validateFileAgainstBucket(file, bucket);
  if (!kind) {
    throw new Error("Le type de fichier choisi n’est pas pris en charge.");
  }

  const role: ProjectMediaRole =
    kind === "image"
      ? media.role === "profile_photo"
        ? "profile_photo"
        : media.role === "cover"
          ? "cover"
          : "gallery"
      : kind === "video"
        ? "project_video"
        : media.role === "cv"
          ? "cv"
          : "project_document";
  const objectPath = createPortfolioObjectPath(projectId, file.name);
  await uploadPortfolioObject(file, objectPath, onProgress);

  const result = await replaceAdminProjectMedia({
    data: {
      projectId,
      mediaId: media.id,
      objectPath,
      kind,
      role,
      label: media.label,
      alt_text: media.alt_text,
      sort_order: media.sort_order,
      is_public: media.is_public,
      metadata: {
        original_name: file.name,
        content_type: file.type,
        file_size: file.size,
        ...(typeof media.metadata["source_static_reference_path"] === "string"
          ? { source_static_reference_path: media.metadata["source_static_reference_path"] }
          : {}),
      },
    },
  });

  if (!result.ok) {
    try {
      await removePortfolioObject(objectPath);
    } catch (cleanupError) {
      const cleanupMessage =
        cleanupError instanceof Error ? ` Nettoyage Storage échoué : ${cleanupError.message}` : "";
      throw new Error(`${getMediaOperationMessage(result.code)}${cleanupMessage}`);
    }
    throw new Error(getMediaOperationMessage(result.code));
  }

  return { cleanupPending: result.cleanupPending };
}
