'use client';

import { useEffect, useState, type ChangeEvent } from 'react';
import { Button, FormErrorBanner, uiStyles } from '@/components/ui';
import { deleteMyAvatar, uploadMyAvatar } from '@/lib/profileApi';

const extensionsByType: Record<string, RegExp> = {
  'image/png': /\.png$/i,
  'image/jpeg': /\.jpe?g$/i,
  'image/webp': /\.webp$/i,
};

export function AvatarEditor({ avatarUrl, onChange }: {
  avatarUrl: string | null;
  onChange: (avatarUrl: string | null) => Promise<void>;
}) {
  const [selection, setSelection] = useState<{ file: File; previewUrl: string } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const busy = progress !== null || isRemoving;

  useEffect(() => () => {
    if (selection) URL.revokeObjectURL(selection.previewUrl);
  }, [selection]);

  function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const candidate = event.target.files?.[0];
    event.target.value = '';
    if (!candidate) return;

    setSelection(null);
    setSuccess(null);
    if (!extensionsByType[candidate.type]?.test(candidate.name)) {
      setError('Selecciona una imagen PNG, JPEG o WebP con la extensión correspondiente.');
      return;
    }
    if (candidate.size === 0 || candidate.size > 2 * 1024 * 1024) {
      setError('La imagen debe pesar entre 1 byte y 2 MiB.');
      return;
    }
    setError(null);
    setSelection({ file: candidate, previewUrl: URL.createObjectURL(candidate) });
  }

  async function upload() {
    if (!selection || busy) return;
    setProgress(0);
    setError(null);
    setSuccess(null);
    try {
      const result = await uploadMyAvatar(selection.file, setProgress);
      await onChange(result.avatarUrl);
      setSelection(null);
      setSuccess('Avatar actualizado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo subir el avatar.');
    } finally {
      setProgress(null);
    }
  }

  async function remove() {
    if (busy) return;
    setIsRemoving(true);
    setError(null);
    setSuccess(null);
    try {
      await deleteMyAvatar();
      await onChange(null);
      setSelection(null);
      setSuccess('Avatar eliminado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el avatar.');
    } finally {
      setIsRemoving(false);
    }
  }

  return (
    <section aria-labelledby="avatar-heading" className={`max-w-xl space-y-4 ${uiStyles.surfaceCard}`}>
      <h2 id="avatar-heading" className="text-lg font-semibold">Foto de perfil</h2>
      <div className="space-y-1">
        <label htmlFor="avatar-file" className={uiStyles.formLabel}>Seleccionar imagen</label>
        <input
          id="avatar-file"
          type="file"
          accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
          aria-describedby="avatar-formats"
          disabled={busy}
          onChange={selectFile}
          className={uiStyles.input}
        />
        <p id="avatar-formats" className="text-sm text-on-surface-variant">PNG, JPEG o WebP. Máximo 2 MiB.</p>
      </div>

      {selection && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={selection.previewUrl} alt="Vista previa del avatar" className="h-20 w-20 rounded-full object-cover" />
      )}
      {progress !== null && (
        <div className="space-y-1">
          <label htmlFor="avatar-progress" className="block text-sm">Subiendo avatar</label>
          <progress id="avatar-progress" value={progress} max={100} className="w-full" />
        </div>
      )}

      <FormErrorBanner error={error} />
      {success && <p role="status" className={uiStyles.infoCallout}>{success}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="primary" disabled={!selection || busy} onClick={upload}>Subir avatar</Button>
        {selection && <Button type="button" variant="ghost" disabled={busy} onClick={() => setSelection(null)}>Cancelar selección</Button>}
        {avatarUrl && <Button type="button" variant="secondary" disabled={busy} onClick={remove}>Quitar avatar</Button>}
      </div>
    </section>
  );
}
