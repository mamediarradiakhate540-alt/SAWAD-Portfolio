import { useEffect, useState } from "react";

import { useAdminLanguage } from "@/components/admin/admin-language";
import { getAdminPortfolioMediaBucket } from "@/lib/supabase/admin-project-functions";
import {
  isPortfolioSiteAssetObjectPath,
  parsePortfolioSiteAssetReference,
  type PortfolioSiteAssetField,
} from "@/lib/supabase/media-storage";
import { uploadPortfolioSiteAsset } from "@/lib/supabase/media-upload-client";

const acceptByField: Record<PortfolioSiteAssetField, string> = {
  logo: "image/png,image/jpeg,image/webp,image/avif",
  footerLogo: "image/png,image/jpeg,image/webp,image/avif",
  favicon: "image/png,image/webp",
  heroImage: "image/png,image/jpeg,image/webp,image/avif",
  portrait: "image/png,image/jpeg,image/webp,image/avif",
  cv: "application/pdf",
};

export function PortfolioSiteAssetFieldInput({
  field,
  label,
  value,
  previewUrl,
  onUploaded,
}: {
  field: PortfolioSiteAssetField;
  label: string;
  value: string;
  previewUrl?: string;
  onUploaded: (reference: string) => void;
}) {
  const { t } = useAdminLanguage();
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [fileName, setFileName] = useState("");
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () => () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    },
    [localPreview],
  );

  async function handleFileChange(file: File | undefined) {
    if (!file || uploading) return;
    setFileName(file.name);
    setError(null);
    setUploading(true);
    setProgress(0);
    try {
      const bucket = await getAdminPortfolioMediaBucket();
      if (!bucket.ok) {
        throw new Error(
          bucket.message ?? "Le bucket privé des médias du portfolio n’est pas disponible.",
        );
      }
      const reference = await uploadPortfolioSiteAsset({
        file,
        field,
        bucket,
        onProgress: setProgress,
      });
      const objectUrl = URL.createObjectURL(file);
      setLocalPreview((current) => {
        if (current) URL.revokeObjectURL(current);
        return objectUrl;
      });
      onUploaded(reference);
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "Le téléversement du média global a échoué.",
      );
    } finally {
      setUploading(false);
    }
  }

  const objectPath = parsePortfolioSiteAssetReference(value);
  const currentName = objectPath && isPortfolioSiteAssetObjectPath(objectPath)
    ? objectPath.slice(objectPath.lastIndexOf("/") + 1)
    : value.split("/").pop();
  const currentPreview = localPreview ?? previewUrl ?? (objectPath ? null : value);
  const imageField = field !== "cv";

  return (
    <div className="grid gap-2 border-t border-[#6B6B6B] pt-4">
      <label className="grid gap-2 text-sm">
        <span className="font-medium">{t(label)}</span>
        <input
          accept={acceptByField[field]}
          className="min-h-10 w-full border border-[#6B6B6B] bg-black px-3 py-2 text-white file:mr-3 file:border-0 file:bg-white file:px-3 file:py-1 file:text-black"
          disabled={uploading}
          onChange={(event) => {
            void handleFileChange(event.currentTarget.files?.[0]);
            event.currentTarget.value = "";
          }}
          type="file"
        />
      </label>
      {fileName && (
        <p className="text-xs text-[#E8E8E8]">
          {t("Fichier sélectionné")} : <span className="break-all">{fileName}</span>
        </p>
      )}
      {!fileName && currentName && (
        <p className="text-xs text-[#6B6B6B]">
          {t("Fichier actuel")} : <span className="break-all">{currentName}</span>
        </p>
      )}
      {uploading && (
        <p className="text-xs text-[#E8E8E8]" role="status">
          {t("Téléversement…")} {progress}%
        </p>
      )}
      {error && (
        <p className="text-sm text-[#E8E8E8]" role="alert">
          {error}
        </p>
      )}
      {currentPreview &&
        (imageField ? (
          <img
            alt={`${t("Aperçu")} — ${t(label)}`}
            className="max-h-40 max-w-64 border border-[#6B6B6B] object-contain"
            src={currentPreview}
          />
        ) : (
          <a
            className="w-fit text-sm underline"
            href={currentPreview}
            rel="noopener noreferrer"
            target="_blank"
          >
            {t("Aperçu du fichier PDF")}
          </a>
        ))}
    </div>
  );
}
