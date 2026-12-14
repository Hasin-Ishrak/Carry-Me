'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import { ImageUp, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { api, errorMessage } from '@/lib/api';
import { initials, saveStoredUser } from '@/lib/auth';
import type { User } from '@/lib/types';

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 2 * 1024 * 1024;

export function AvatarUploader({
  name,
  avatarUrl,
  onUploaded,
}: {
  name: string;
  avatarUrl: string | null;
  onUploaded: (user: User) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError('Use a JPEG, PNG or WebP image.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('That image is larger than 2 MB. Pick a smaller file.');
      return;
    }

    setUploading(true);
    setError(null);
    try {
      const updated = await api.uploadAvatar(file);
      saveStoredUser(updated);
      onUploaded(updated);
      toast.success('Avatar updated');
    } catch (cause) {
      const message = errorMessage(cause);
      setError(message);
      toast.error('Avatar not updated', { description: message });
    } finally {
      setUploading(false);
    }
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Reset so picking the same file twice still fires a change event.
    event.target.value = '';
    if (file) void upload(file);
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar className="h-16 w-16 rounded-sm border-ink/15 bg-white">
        {avatarUrl ? <AvatarImage src={avatarUrl} alt="" /> : null}
        <AvatarFallback className="font-mono text-[13px]">{initials(name)}</AvatarFallback>
      </Avatar>

      <div className="min-w-0 flex-1 basis-52 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
          >
            {uploading ? <Loader2 className="animate-spin" /> : <ImageUp />}
            {uploading ? 'Uploading' : avatarUrl ? 'Replace photo' : 'Upload photo'}
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPTED_TYPES.join(',')}
            onChange={onFileChange}
            className="sr-only"
            aria-label="Avatar image"
            tabIndex={-1}
          />
        </div>
        <p className="text-[11px] leading-relaxed text-ink-muted">
          JPEG, PNG or WebP. Max 2 MB.
        </p>
        {error && (
          <p role="alert" className="text-[11px] leading-relaxed text-destructive">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
