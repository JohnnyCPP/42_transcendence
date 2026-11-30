import { ApiError, apiFetch, resolveApiUrl } from '@/lib/apiClient';

export type UpdateMyProfileInput = {
  displayName?: string | null;
  bio?: string | null;
  email?: string | null;
};

export type ProfileUser = {
  id: string;
  username: string;
  email: string | null;
  displayName: string | null;
  bio: string | null;
  avatarUrl: string | null;
};

export function getMyProfile(): Promise<{ user: ProfileUser }> {
  return apiFetch('/users/me');
}

export function updateMyProfile(
  input: UpdateMyProfileInput
): Promise<{ user: ProfileUser }> {
  return apiFetch('/users/me', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function uploadMyAvatar(
  file: File,
  onProgress: (percent: number) => void,
): Promise<{ avatarUrl: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', resolveApiUrl('/users/me/avatar'));
    xhr.withCredentials = true;
    xhr.responseType = 'json';
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round(event.loaded * 100 / event.total));
    };
    xhr.onload = () => {
      if (xhr.status === 201 && typeof xhr.response?.avatarUrl === 'string') {
        resolve(xhr.response);
      } else {
        reject(new ApiError(xhr.response?.message ?? 'No se pudo subir el avatar.',
          xhr.response?.error ?? 'AVATAR_UPLOAD_FAILED', xhr.status));
      }
    };
    xhr.onerror = () => reject(new Error('No se pudo conectar con el servidor.'));
    xhr.onabort = () => reject(new Error('Se canceló la subida.'));
    const body = new FormData();
    body.append('avatar', file);
    xhr.send(body);
  });
}

export function deleteMyAvatar(): Promise<void> {
  return apiFetch('/users/me/avatar', { method: 'DELETE' });
}
